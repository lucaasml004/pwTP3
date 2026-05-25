import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PortfolioService } from './services/portfolio.service';
import { Stock, APIConfig, Transaction } from './models/stock.model';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  title = 'TradeLuucks';
  
  // Estados da Aplicação
  stocks = signal<Stock[]>([]);
  quotes = signal<{ [ticker: string]: { price: number; fallback: boolean; error: string | null } }>({});
  apiConfig = signal<APIConfig>({ provider: 'marketstack', apiKey: '5555671766bb78f0f63716f23d56334b' });
  apiProviderInput = signal<'simulated' | 'finnhub' | 'alphavantage' | 'marketstack'>('marketstack');
  apiKeyInput = signal<string>('5555671766bb78f0f63716f23d56334b');
  loading = signal<boolean>(false);
  errorMessage = signal<string>('');
  successMessage = signal<string>('');
  lastUpdated = signal<string>('');
  animateFlash = signal<boolean>(false);

  // Estados de Transações e Carteira
  transactions = signal<Transaction[]>([]);
  showTxModal = signal<boolean>(false);
  modalTx = signal<Transaction>({
    ticker: '',
    empresa: '',
    tipo: 'BUY',
    quantidade: 1,
    preco: 100.0,
    data: ''
  });

  // Ticker Tape computado dinamicamente
  tickerTapeItems = computed(() => {
    const portfolioItems = this.stocksCalculated().map(s => {
      const ticker = s.ticker.toUpperCase();
      const price = s.cotacaoDia;
      const variation = s.variacao;
      return {
        ticker,
        price,
        variation,
        isPositive: variation >= 0
      };
    });

    const defaults = [
      { ticker: 'AAPL', price: 189.84, variation: 1.24, isPositive: true },
      { ticker: 'NVDA', price: 948.79, variation: 3.52, isPositive: true },
      { ticker: 'MSFT', price: 421.90, variation: 0.54, isPositive: true },
      { ticker: 'TSLA', price: 179.24, variation: -2.15, isPositive: false },
      { ticker: 'AMZN', price: 180.75, variation: -0.45, isPositive: false },
      { ticker: 'GOOGL', price: 173.96, variation: 0.88, isPositive: true },
      { ticker: 'NFLX', price: 610.15, variation: -1.15, isPositive: false },
      { ticker: 'BTC/USD', price: 68420.50, variation: 2.45, isPositive: true }
    ];

    const portfolioTickers = new Set(portfolioItems.map(item => item.ticker));
    const filteredDefaults = defaults.filter(d => !portfolioTickers.has(d.ticker));

    return [...portfolioItems, ...filteredDefaults];
  });
  
  // Controlo de Modais e Paineis
  showModal = signal<boolean>(false);
  showSettings = signal<boolean>(false);
  isEditing = signal<boolean>(false);
  
  // Modelo para o formulário
  modalStock = signal<Stock>({
    ticker: '',
    empresa: '',
    data_compra: '',
    quantidade: 1,
    preco_compra: 1
  });

  // Gráficos SVG (Computados dinamicamente com base nas ações e cotações)
  totalAcquisition = computed(() => {
    return this.stocks().reduce((acc, stock) => acc + (stock.quantidade * stock.preco_compra), 0);
  });

  totalCurrentValue = computed(() => {
    return this.stocks().reduce((acc, stock) => {
      const ticker = stock.ticker.toUpperCase();
      const currentPrice = this.quotes()[ticker]?.price ?? stock.preco_simulado ?? stock.preco_compra;
      return acc + (stock.quantidade * currentPrice);
    }, 0);
  });

  totalVariationPercent = computed(() => {
    const acq = this.totalAcquisition();
    const curr = this.totalCurrentValue();
    if (acq === 0) return 0;
    return ((curr - acq) / acq) * 100;
  });

  // Dados computados para cada linha de ação (para uso em template e gráficos)
  stocksCalculated = computed(() => {
    return this.stocks().map(stock => {
      const ticker = stock.ticker.toUpperCase();
      const cotacaoDia = this.quotes()[ticker]?.price ?? stock.preco_simulado ?? stock.preco_compra;
      const totalCusto = stock.quantidade * stock.preco_compra;
      const valorAtual = stock.quantidade * cotacaoDia;
      const variacao = totalCusto === 0 ? 0 : ((cotacaoDia - stock.preco_compra) / stock.preco_compra) * 100;
      
      return {
        ...stock,
        cotacaoDia,
        totalCusto,
        valorAtual,
        variacao
      };
    });
  });

  // Donut Chart SVG data
  donutSlices = computed(() => {
    const calculated = this.stocksCalculated();
    const total = this.totalCurrentValue();
    if (total === 0 || calculated.length === 0) return [];

    let accumulatedPercentage = 0;
    const colors = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#3b82f6'];

    return calculated.map((stock, index) => {
      const share = stock.valorAtual / total;
      const percentage = share * 100;
      const strokeDasharray = `${percentage} ${100 - percentage}`;
      const strokeDashoffset = 100 - accumulatedPercentage + 25; // Rotacionar +25 para começar no topo
      accumulatedPercentage += percentage;

      return {
        ticker: stock.ticker,
        empresa: stock.empresa,
        percentage,
        valor: stock.valorAtual,
        strokeDasharray,
        strokeDashoffset,
        color: colors[index % colors.length]
      };
    });
  });

  // Bar Chart SVG data (Custo vs Valor Atual)
  barChartData = computed(() => {
    const calculated = this.stocksCalculated();
    if (calculated.length === 0) return [];
    
    // Encontrar o maior valor para escalar as barras
    const maxVal = Math.max(...calculated.map(s => Math.max(s.totalCusto, s.valorAtual)), 100);
    
    return calculated.map(stock => {
      // Escalar para um máximo de 140px de altura no SVG
      const custoHeight = (stock.totalCusto / maxVal) * 140;
      const valorHeight = (stock.valorAtual / maxVal) * 140;
      
      return {
        ticker: stock.ticker,
        totalCusto: stock.totalCusto,
        valorAtual: stock.valorAtual,
        custoHeight,
        valorHeight,
        custoy: 150 - custoHeight,
        valory: 150 - valorHeight
      };
    });
  });

  constructor(private portfolioService: PortfolioService) {}

  ngOnInit(): void {
    // Carregar configurações do localStorage
    const config = this.portfolioService.getApiConfig();
    this.apiConfig.set(config);
    this.apiProviderInput.set(config.provider);
    this.apiKeyInput.set(config.apiKey);
    
    // Iniciar carregamento dos dados da BD
    this.loadData();
  }

  // Carregar dados e cotações
  loadData(): void {
    this.loading.set(true);
    this.portfolioService.loadStocks().subscribe({
      next: (stocks) => {
        this.stocks.set(stocks);
        this.fetchQuotes();
      },
      error: (err) => {
        this.showError('Erro ao carregar dados. Certifique-se de que o servidor Node.js está ligado (porta 3000).');
        this.loading.set(false);
      }
    });

    this.portfolioService.loadTransactions().subscribe({
      next: (txs) => {
        this.transactions.set(txs);
      },
      error: (err) => {
        console.error('Erro ao obter transações:', err);
      }
    });
  }

  // Obter cotações reais ou simuladas
  fetchQuotes(): void {
    this.portfolioService.fetchQuotes(this.apiConfig()).subscribe({
      next: (response) => {
        if (response.success) {
          this.quotes.set(response.quotes);
          
          // Guardar a data e hora da última atualização
          const now = new Date();
          const timeString = now.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          this.lastUpdated.set(timeString);

          // Trigar a animação de flash na tabela
          this.animateFlash.set(true);
          setTimeout(() => {
            this.animateFlash.set(false);
          }, 1000);
          
          // Verificar se alguma API externa falhou e deu fallback
          const errorTickers = Object.keys(response.quotes).filter(k => response.quotes[k].fallback && response.quotes[k].error);
          if (errorTickers.length > 0 && this.apiConfig().provider !== 'simulated') {
            this.showFeedbackMessage(`Aviso: Algumas cotações reverteram para modo simulado devido a limites ou erros da API externa.`, 'warning');
          } else {
            this.showSuccess('Cotações atualizadas com sucesso!');
          }
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.showError('Erro ao obter cotações do servidor.');
        this.loading.set(false);
      }
    });
  }

  // Abrir modal de criação
  openAddModal(): void {
    this.isEditing.set(false);
    this.modalStock.set({
      ticker: '',
      empresa: '',
      data_compra: new Date().toISOString().split('T')[0], // data de hoje por padrão
      quantidade: 1,
      preco_compra: 100.00
    });
    this.showModal.set(true);
  }

  // Abrir modal de edição
  openEditModal(stock: Stock): void {
    this.isEditing.set(true);
    // Criar uma cópia para evitar editar diretamente no estado antes de submeter
    this.modalStock.set({ ...stock });
    this.showModal.set(true);
  }

  // Comprar ativos (Abre modal de transação)
  openBuyModal(stock?: any): void {
    this.modalTx.set({
      ticker: stock ? stock.ticker : '',
      empresa: stock ? stock.empresa : '',
      tipo: 'BUY',
      quantidade: 1,
      preco: stock ? (this.quotes()[stock.ticker.toUpperCase()]?.price ?? stock.preco_compra) : 100.00,
      data: new Date().toISOString().split('T')[0]
    });
    this.showTxModal.set(true);
  }

  // Vender ativos (Abre modal de transação)
  openSellModal(stock: any): void {
    this.modalTx.set({
      ticker: stock.ticker,
      empresa: stock.empresa,
      tipo: 'SELL',
      quantidade: 1,
      preco: this.quotes()[stock.ticker.toUpperCase()]?.price ?? stock.preco_simulado ?? stock.preco_compra,
      data: new Date().toISOString().split('T')[0]
    });
    this.showTxModal.set(true);
  }

  closeTxModal(): void {
    this.showTxModal.set(false);
  }

  onSubmitTx(): void {
    const tx = this.modalTx();
    if (!tx.ticker || !tx.empresa || !tx.data || tx.quantidade <= 0 || tx.preco <= 0) {
      this.showError('Preencha todos os campos com valores válidos.');
      return;
    }

    this.loading.set(true);
    this.portfolioService.executeTransaction(tx).subscribe({
      next: (res) => {
        this.showSuccess(res.message || 'Transação efetuada com sucesso!');
        this.closeTxModal();
        this.loadData();
      },
      error: (err) => {
        this.showError(err.error?.error || 'Erro ao efetuar transação.');
        this.loading.set(false);
      }
    });
  }

  // Fechar modal
  closeModal(): void {
    this.showModal.set(false);
  }

  // Submeter formulário do stock (Criar/Editar)
  onSubmitStock(): void {
    const s = this.modalStock();
    if (!s.ticker || !s.empresa || !s.data_compra || s.quantidade <= 0 || s.preco_compra <= 0) {
      this.showError('Preencha todos os campos com valores válidos.');
      return;
    }

    this.loading.set(true);
    this.portfolioService.saveStock(s).subscribe({
      next: () => {
        this.showSuccess(this.isEditing() ? 'Ação atualizada com sucesso!' : 'Ação adicionada com sucesso!');
        this.closeModal();
        this.loadData();
      },
      error: (err) => {
        this.showError('Erro ao guardar a ação na base de dados.');
        this.loading.set(false);
      }
    });
  }

  // Eliminar stock da carteira
  onDeleteStock(stock: Stock): void {
    const stockId = stock._id || stock.id;
    if (!stockId) return;
    if (confirm(`Tem a certeza de que deseja eliminar a ação ${stock.ticker} (${stock.empresa}) da sua carteira?`)) {
      this.loading.set(true);
      this.portfolioService.deleteStock(stockId).subscribe({
        next: () => {
          this.showSuccess('Ação eliminada com sucesso!');
          this.loadData();
        },
        error: (err) => {
          this.showError('Erro ao eliminar a ação.');
          this.loading.set(false);
        }
      });
    }
  }

  // Alternar visualização do painel de Configurações
  toggleSettings(): void {
    this.showSettings.set(!this.showSettings());
  }

  // Atualizar Definições de API
  onSaveApiConfig(): void {
    const config: APIConfig = {
      provider: this.apiProviderInput(),
      apiKey: this.apiKeyInput()
    };
    this.apiConfig.set(config);
    this.portfolioService.saveApiConfig(config);
    
    this.loading.set(true);
    this.fetchQuotes();
    this.showSuccess('Definições da API de cotações atualizadas!');
  }

  // Atualizar rapidamente o preço simulado (para demo em sala de aula)
  onUpdateSimulatedPrice(stock: Stock, newPrice: string): void {
    const price = parseFloat(newPrice);
    if (isNaN(price) || price <= 0) {
      this.showError('Insira um preço simulado válido.');
      return;
    }

    const updatedStock: Stock = {
      ...stock,
      preco_simulado: price
    };

    this.portfolioService.saveStock(updatedStock).subscribe({
      next: () => {
        this.fetchQuotes();
        this.showFeedbackMessage(`Preço simulado de ${stock.ticker} atualizado para ${price} USD!`, 'success');
      },
      error: () => {
        this.showError('Erro ao atualizar preço simulado.');
      }
    });
  }

  // Exportar dados da carteira para ficheiro JSON
  onExportJson(): void {
    // Exporta apenas os dados relevantes sem metadados internos
    const dataToExport = this.stocks().map(s => ({
      ticker: s.ticker,
      empresa: s.empresa,
      data_compra: s.data_compra,
      quantidade: s.quantidade,
      preco_compra: s.preco_compra,
      preco_simulado: s.preco_simulado
    }));

    const jsonString = JSON.stringify(dataToExport, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `carteira_acoes_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    window.URL.revokeObjectURL(url);
    this.showSuccess('Carteira exportada para ficheiro JSON com sucesso!');
  }

  // Importar dados da carteira a partir de ficheiro JSON
  onImportJson(event: any): void {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e: any) => {
      try {
        const stocksImported = JSON.parse(e.target.result);
        if (!Array.isArray(stocksImported)) {
          this.showError('Ficheiro JSON inválido. Deve conter uma lista de ações.');
          return;
        }

        this.loading.set(true);
        this.portfolioService.importFromJson(stocksImported).subscribe({
          next: (res) => {
            this.showSuccess(`Importação efetuada! ${res.message || ''}`);
            this.loadData();
          },
          error: (err) => {
            this.showError('Erro ao enviar dados do ficheiro JSON para o servidor.');
            this.loading.set(false);
          }
        });
      } catch (err) {
        this.showError('Erro ao analisar o ficheiro JSON. Verifique se o formato está correto.');
      }
    };
    reader.readAsText(file);
    
    // Limpar o input do ficheiro para permitir re-upload do mesmo ficheiro
    event.target.value = '';
  }

  // --- MENSAGENS DE NOTIFICAÇÃO ---

  private showSuccess(msg: string): void {
    this.successMessage.set(msg);
    setTimeout(() => this.successMessage.set(''), 4000);
  }

  private showError(msg: string): void {
    this.errorMessage.set(msg);
    setTimeout(() => this.errorMessage.set(''), 5000);
  }

  private showFeedbackMessage(msg: string, type: 'success' | 'warning'): void {
    if (type === 'success') {
      this.showSuccess(msg);
    } else {
      this.errorMessage.set(msg);
      setTimeout(() => this.errorMessage.set(''), 6000);
    }
  }
}
