require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const https = require('https');
const http = require('http');
const Stock = require('./models/Stock');
const Transaction = require('./models/Transaction');

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================================
// MIDDLEWARES
// ============================================================
app.use(cors());
app.use(express.json());

// ============================================================
// CONEXÃO AO MONGODB ATLAS
// ============================================================
mongoose
  .connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('✅ Conectado ao MongoDB Atlas com sucesso!');
    await seedDemoData();
  })
  .catch((err) => {
    console.error('❌ Erro ao conectar ao MongoDB Atlas:', err.message);
    process.exit(1);
  });

// Inserir dados de demonstração se a coleção estiver vazia
async function seedDemoData() {
  const count = await Stock.countDocuments();
  if (count === 0) {
    await Stock.insertMany([
      {
        ticker: 'MSFT',
        empresa: 'Microsoft',
        data_compra: '2026-03-01',
        quantidade: 20,
        preco_compra: 320.0,
        preco_simulado: 330.0,
      },
      {
        ticker: 'TSLA',
        empresa: 'Tesla',
        data_compra: '2026-03-20',
        quantidade: 50,
        preco_compra: 220.0,
        preco_simulado: 224.0,
      },
    ]);
    console.log('📦 Dados de demonstração de ações inseridos no MongoDB.');
  }

  const txCount = await Transaction.countDocuments();
  if (txCount === 0) {
    await Transaction.insertMany([
      {
        ticker: 'MSFT',
        empresa: 'Microsoft',
        tipo: 'BUY',
        quantidade: 20,
        preco: 320.0,
        data: '2026-03-01'
      },
      {
        ticker: 'TSLA',
        empresa: 'Tesla',
        tipo: 'BUY',
        quantidade: 50,
        preco: 220.0,
        data: '2026-03-20'
      }
    ]);
    console.log('📦 Dados de demonstração de transações inseridos no MongoDB.');
  }
}

// ============================================================
// ROTA: GET /api/stocks — Listar todas as ações
// ============================================================
app.get('/api/stocks', async (req, res) => {
  try {
    const stocks = await Stock.find().sort({ ticker: 1 });
    res.json(stocks);
  } catch (err) {
    res.status(500).json({ success: false, error: 'Erro ao ler ações: ' + err.message });
  }
});

// ============================================================
// ROTA: POST /api/stocks — Criar ou atualizar ação (por ticker)
// ============================================================
app.post('/api/stocks', async (req, res) => {
  const { ticker, empresa, data_compra, quantidade, preco_compra, preco_simulado } = req.body;

  if (!ticker || !empresa || !data_compra || quantidade == null || preco_compra == null) {
    return res.status(400).json({ success: false, error: 'Dados incompletos.' });
  }

  try {
    const precoSim = preco_simulado != null ? preco_simulado : preco_compra;

    const stock = await Stock.findOneAndUpdate(
      { ticker: ticker.toUpperCase() },
      { ticker: ticker.toUpperCase(), empresa, data_compra, quantidade, preco_compra, preco_simulado: precoSim },
      { upsert: true, new: true, runValidators: true }
    );

    res.json({ success: true, message: 'Ação guardada com sucesso!', id: stock._id });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Erro ao guardar ação: ' + err.message });
  }
});

// ============================================================
// ROTA: PUT /api/stocks/:id — Atualizar ação por ID
// ============================================================
app.put('/api/stocks/:id', async (req, res) => {
  const { id } = req.params;
  const { ticker, empresa, data_compra, quantidade, preco_compra, preco_simulado } = req.body;

  try {
    const stock = await Stock.findById(id);
    if (!stock) {
      return res.status(404).json({ success: false, error: 'Ação não encontrada.' });
    }

    if (ticker) stock.ticker = ticker.toUpperCase();
    if (empresa) stock.empresa = empresa;
    if (data_compra) stock.data_compra = data_compra;
    if (quantidade != null) stock.quantidade = quantidade;
    if (preco_compra != null) stock.preco_compra = preco_compra;
    if (preco_simulado != null) stock.preco_simulado = preco_simulado;

    await stock.save();
    res.json({ success: true, message: 'Ação atualizada com sucesso!' });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Erro ao atualizar ação: ' + err.message });
  }
});

// ============================================================
// ROTA: DELETE /api/stocks/:id — Eliminar ação por ID
// ============================================================
app.delete('/api/stocks/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await Stock.findByIdAndDelete(id);
    if (!result) {
      return res.status(404).json({ success: false, error: 'Ação não encontrada.' });
    }
    res.json({ success: true, message: 'Ação eliminada com sucesso!' });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Erro ao eliminar ação: ' + err.message });
  }
});

// ============================================================
// ROTA: POST /api/import — Importar ações via JSON
// ============================================================
app.post('/api/import', async (req, res) => {
  const data = req.body;

  if (!Array.isArray(data)) {
    return res.status(400).json({ success: false, error: 'Ficheiro JSON deve conter uma lista de ações.' });
  }

  try {
    // Limpar coleção e re-inserir
    await Stock.deleteMany({});

    const toInsert = data
      .filter((item) => item.ticker && item.empresa && item.data_compra && item.quantidade != null && item.preco_compra != null)
      .map((item) => ({
        ticker: item.ticker.toUpperCase(),
        empresa: item.empresa,
        data_compra: convertDateToSql(item.data_compra),
        quantidade: parseInt(item.quantidade),
        preco_compra: parseFloat(item.preco_compra),
        preco_simulado: item.preco_simulado != null ? parseFloat(item.preco_simulado) : (item.cotacao_dia != null ? parseFloat(item.cotacao_dia) : parseFloat(item.preco_compra)),
      }));

    await Stock.insertMany(toInsert);
    res.json({ success: true, message: `Importados ${toInsert.length} registos com sucesso!` });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Erro ao importar JSON: ' + err.message });
  }
});

// ============================================================
// ROTA: GET /api/quotes — Obter cotações (simuladas ou reais)
// ============================================================
app.get('/api/quotes', async (req, res) => {
  // Usar variáveis de ambiente como fallback quando o frontend não envia chave
  const provider = req.query.provider || process.env.DEFAULT_PROVIDER || 'simulated';
  const apiKey   = req.query.key     || (provider === 'marketstack' ? process.env.MARKETSTACK_API_KEY : process.env.FINNHUB_API_KEY) || '';

  try {
    const stocks = await Stock.find({}, 'ticker preco_simulado preco_compra');
    const quotes = {};

    for (const stock of stocks) {
      const ticker = stock.ticker.toUpperCase();
      let currentPrice = null;
      let errorMsg = null;
      let usingFallback = false;

      if (provider === 'finnhub' && apiKey) {
        try {
          const data = await fetchUrl(`https://finnhub.io/api/v1/quote?symbol=${ticker}&token=${apiKey}`);
          const json = JSON.parse(data);
          if (json.c && json.c > 0) {
            currentPrice = parseFloat(json.c);
          } else {
            errorMsg = 'Sem cotação da API Finnhub';
          }
        } catch (e) {
          errorMsg = 'Falha na chamada Finnhub';
        }
      } else if (provider === 'alphavantage' && apiKey) {
        try {
          const data = await fetchUrl(`https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${ticker}&apikey=${apiKey}`);
          const json = JSON.parse(data);
          if (json['Global Quote'] && json['Global Quote']['05. price']) {
            currentPrice = parseFloat(json['Global Quote']['05. price']);
          } else {
            errorMsg = json['Note'] ? 'Limite de chamadas API' : 'Símbolo inválido ou erro de API';
          }
        } catch (e) {
          errorMsg = 'Falha na chamada AlphaVantage';
        }
      } else if (provider === 'marketstack' && apiKey) {
        try {
          // Marketstack free tier apenas suporta HTTP
          const data = await fetchUrl(`http://api.marketstack.com/v1/eod/latest?access_key=${apiKey}&symbols=${ticker}`);
          const json = JSON.parse(data);
          if (json.data && json.data.length > 0 && json.data[0].close) {
            currentPrice = parseFloat(json.data[0].close);
          } else {
            errorMsg = 'Sem cotação da API Marketstack';
          }
        } catch (e) {
          errorMsg = 'Falha na chamada Marketstack';
        }
      }

      // Fallback para preço simulado ou preço de compra
      if (currentPrice === null) {
        currentPrice = stock.preco_simulado != null ? stock.preco_simulado : stock.preco_compra;
        usingFallback = true;
      } else {
        // Atualizar preco_simulado com a cotação real obtida (cache local)
        await Stock.findByIdAndUpdate(stock._id, { preco_simulado: currentPrice });
      }

      quotes[ticker] = { price: currentPrice, fallback: usingFallback, error: errorMsg };
    }

    res.json({ success: true, provider, quotes });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Erro ao obter cotações: ' + err.message });
  }
});

// ============================================================
// ROTA: GET /api/transactions — Obter histórico de transações
// ============================================================
app.get('/api/transactions', async (req, res) => {
  try {
    const transactions = await Transaction.find().sort({ data: -1, criado_em: -1 });
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ success: false, error: 'Erro ao obter transações: ' + err.message });
  }
});

// ============================================================
// ROTA: POST /api/transactions — Comprar ou Vender Ações
// ============================================================
app.post('/api/transactions', async (req, res) => {
  const { ticker, empresa, tipo, quantidade, preco, data } = req.body;

  if (!ticker || !empresa || !tipo || !quantidade || !preco || !data) {
    return res.status(400).json({ success: false, error: 'Dados incompletos.' });
  }

  if (quantidade <= 0 || preco <= 0) {
    return res.status(400).json({ success: false, error: 'Quantidade e preço devem ser superiores a zero.' });
  }

  if (tipo !== 'BUY' && tipo !== 'SELL') {
    return res.status(400).json({ success: false, error: 'Tipo de transação inválido.' });
  }

  try {
    const tickerUpper = ticker.toUpperCase();
    let stock = await Stock.findOne({ ticker: tickerUpper });

    if (tipo === 'BUY') {
      if (stock) {
        // Recalcular preço médio de compra e somar quantidades
        const novaQtd = stock.quantidade + parseInt(quantidade);
        const novoPreco = ((stock.quantidade * stock.preco_compra) + (parseInt(quantidade) * parseFloat(preco))) / novaQtd;
        
        stock.quantidade = novaQtd;
        stock.preco_compra = Math.round(novoPreco * 100) / 100;
        stock.data_compra = data;
        await stock.save();
      } else {
        // Criar nova posição
        stock = new Stock({
          ticker: tickerUpper,
          empresa,
          data_compra: data,
          quantidade: parseInt(quantidade),
          preco_compra: parseFloat(preco),
          preco_simulado: parseFloat(preco)
        });
        await stock.save();
      }
    } else if (tipo === 'SELL') {
      if (!stock) {
        return res.status(400).json({ success: false, error: `Não possui nenhuma ação da ${tickerUpper} para vender.` });
      }

      if (stock.quantidade < parseInt(quantidade)) {
        return res.status(400).json({ success: false, error: `Quantidade insuficiente. Possui apenas ${stock.quantidade} ações da ${tickerUpper}.` });
      }

      if (stock.quantidade === parseInt(quantidade)) {
        // Vendeu tudo: eliminar
        await Stock.deleteOne({ _id: stock._id });
      } else {
        // Reduzir quantidade
        stock.quantidade -= parseInt(quantidade);
        await stock.save();
      }
    }

    // Gravar registo de transação
    const transaction = new Transaction({
      ticker: tickerUpper,
      empresa,
      tipo,
      quantidade: parseInt(quantidade),
      preco: parseFloat(preco),
      data
    });
    await transaction.save();

    res.json({ success: true, message: `Transação de ${tipo === 'BUY' ? 'compra' : 'venda'} registada com sucesso!` });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Erro ao registar transação: ' + err.message });
  }
});

// ============================================================
// FUNÇÕES AUXILIARES
// ============================================================

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    lib.get(url, { headers: { 'User-Agent': 'StockPortfolioApp/1.0' } }, (resp) => {
      let data = '';
      resp.on('data', (chunk) => (data += chunk));
      resp.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

function convertDateToSql(dateStr) {
  if (!dateStr) return new Date().toISOString().split('T')[0];
  const normalized = dateStr.replace(/[/.]/g, '-');
  const parts = normalized.split('-');
  if (parts.length === 3) {
    if (parts[0].length === 4) return normalized; // já yyyy-mm-dd
    const day = parts[0].padStart(2, '0');
    const month = parts[1].padStart(2, '0');
    const year = parts[2];
    return `${year}-${month}-${day}`;
  }
  return new Date().toISOString().split('T')[0];
}

// ============================================================
// INICIAR SERVIDOR
// ============================================================
app.listen(PORT, () => {
  console.log(`🚀 Servidor Portfolio API a correr em http://localhost:${PORT}`);
  console.log(`📡 Endpoints disponíveis:`);
  console.log(`   GET    http://localhost:${PORT}/api/stocks`);
  console.log(`   POST   http://localhost:${PORT}/api/stocks`);
  console.log(`   PUT    http://localhost:${PORT}/api/stocks/:id`);
  console.log(`   DELETE http://localhost:${PORT}/api/stocks/:id`);
  console.log(`   POST   http://localhost:${PORT}/api/import`);
  console.log(`   GET    http://localhost:${PORT}/api/quotes`);
});
