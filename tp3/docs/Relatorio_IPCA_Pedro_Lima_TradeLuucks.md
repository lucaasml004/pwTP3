# Relatório do Projeto — TradeLuucks

**IPCA | Pedro Lima**  
**Curso:** Desenvolvimento Web e Multimedia  

---

## 1. Visão Geral do Trabalho
O trabalho consiste numa aplicação web (SPA) chamada **TradeLuucks**, que representa uma **carteira digital de ações**. A aplicação permite:

- Gerir as ações da carteira (adicionar, editar e eliminar posições)
- Simular e/ou obter **cotações reais** de mercado
- Calcular e apresentar indicadores financeiros (valor investido, valor atual, variação)
- Executar **operações de compra e venda** registando transações
- Visualizar gráficos (donut e barras) com base na carteira
- Exportar/importar a carteira em ficheiro **JSON**

A solução é composta por:

- **Front-end Angular** (portfolio-app)
- **Back-end Node.js/Express** com **MongoDB Atlas** (backend)

---

## 2. Tecnologias e Dependências
### Front-end (Angular)
- **Angular 21.2.x**
- **RxJS** para manipulação de dados assíncronos
- **HttpClient** para consumo do backend
- **signals / computed** (abordagem reativa para estado e cálculos)

### Back-end (Node.js/Express)
- **express** (API REST)
- **mongoose** (modelação e acesso ao MongoDB)
- **cors** (para permitir chamadas do front ao backend)
- **dotenv** (carregamento de variáveis de ambiente)
- Fetch HTTP interno via **http/https** para chamar providers externos de cotações

---

## 3. Como Funciona (Arquitetura)
### 3.1 Fluxo principal
1. O utilizador abre a aplicação Angular.
2. O componente principal carrega dados via chamadas HTTP para o backend:
   - Lista de stocks/posições
   - Histórico de transações
3. Depois de carregar as posições, o front chama o backend para obter **cotações**.
4. O backend consulta a provider externa (Finnhub / AlphaVantage / Marketstack) **ou** usa fallback.
5. As cotações são devolvidas ao front, que atualiza:
   - Tabela de posições
   - Gráficos e KPIs

### 3.2 Estrutura de dados
No backend existem 2 coleções no MongoDB:

- `portfolio_stocks`
  - `ticker`, `empresa`, `data_compra`, `quantidade`, `preco_compra`, `preco_simulado`
- `portfolio_transactions`
  - `ticker`, `empresa`, `tipo` (BUY/SELL), `quantidade`, `preco`, `data`

---

## 4. O que eu uso (Componentes do Projeto)
### 4.1 Front-end
#### Arquivo principal da UI
- **portfolio-app/src/app/app.ts**
  - Contém a lógica de estado (stocks, quotes, transações)
  - Computa KPIs e dados para gráficos
  - Implementa modais:
    - Modal de adicionar/editar stock
    - Modal de negociação (compra/venda)
  - Implementa export/import JSON
  - Implementa configuração de providers de cotações

#### Template HTML
- **portfolio-app/src/app/app.html**
  - Renderiza:
    - Tabela de posições
    - Tabela de transações
    - Gráficos SVG (donut e barras)
    - Modais e overlay de carregamento

#### Serviço de comunicação com o backend
- **portfolio-app/src/app/services/portfolio.service.ts**
  - Centraliza as chamadas HTTP:
    - `loadStocks()` → GET `/api/stocks`
    - `saveStock()` → POST `/api/stocks` ou PUT `/api/stocks/:id`
    - `deleteStock()` → DELETE `/api/stocks/:id`
    - `importFromJson()` → POST `/api/import`
    - `fetchQuotes()` → GET `/api/quotes` com query params `provider` e `key`
    - `loadTransactions()` → GET `/api/transactions`
    - `executeTransaction()` → POST `/api/transactions`

#### Modelos TypeScript
- **portfolio-app/src/app/models/stock.model.ts**
  - Interfaces `Stock`, `QuotesResponse`, `APIConfig`, `Transaction`

### 4.2 Back-end
#### Modelos MongoDB (Mongoose)
- **backend/models/Stock.js**
  - Schema `Stock` e serialização (`toJSON`) com campo `id`
  - Coleção: `portfolio_stocks`

- **backend/models/Transaction.js**
  - Schema `Transaction` e serialização (`toJSON`)
  - Coleção: `portfolio_transactions`

#### Servidor e API REST
- **backend/server.js**
  - Inicializa Express
  - Conecta ao MongoDB Atlas via `process.env.MONGODB_URI`
  - Executa um seed com dados de demonstração se as coleções estiverem vazias
  - Define endpoints REST (detalhados na secção 5)
  - Implementa chamadas HTTP às APIs externas de cotações (via `fetchUrl`)

#### SQL (script de apoio)
- **portfolio_db.sql**
  - Contém script de criação e inserção de dados de demonstração
  - No enunciado do trabalho, menciona um contexto de base de dados local (XAMPP), apesar do backend usar MongoDB Atlas.

---

## 5. APIs / Endpoints do Backend
Base URL (no front):
- `http://localhost:3000/api/`

### 5.1 Stocks / Carteira
1) **GET** `/api/stocks`
- Retorna a lista de ações da carteira (ordenadas por `ticker`).

2) **POST** `/api/stocks`
- Cria ou atualiza ação por `ticker` com `findOneAndUpdate(..., { upsert: true })`.

3) **PUT** `/api/stocks/:id`
- Atualiza uma ação específica pelo `_id`.

4) **DELETE** `/api/stocks/:id`
- Remove uma ação pelo `_id`.

5) **POST** `/api/import`
- Recebe um array JSON de stocks e:
  - limpa a coleção (`deleteMany({})`)
  - insere novamente (`insertMany`)

### 5.2 Cotações
6) **GET** `/api/quotes`
- Query params (enviadas pelo front):
  - `provider` (simulated | finnhub | alphavantage | marketstack)
  - `key` (chave do provider)

- Backend:
  - Para cada `ticker` da base de stocks chama uma API externa conforme `provider`
  - Se houver erro/limite ou resposta inválida:
    - faz fallback para `preco_simulado` ou `preco_compra`
  - Se a cotações real for obtida:
    - atualiza localmente `preco_simulado` (cache) via `findByIdAndUpdate`

### 5.3 Transações
7) **GET** `/api/transactions`
- Retorna histórico ordenado por data e `criado_em`.

8) **POST** `/api/transactions`
- Regista operação do tipo **BUY** ou **SELL**.
- Regras do backend:
  - Valida dados (quantidade e preço > 0; tipo apenas BUY/SELL)
  - **BUY**:
    - se stock existir: recalcula preço médio e soma quantidades
    - se não existir: cria nova posição
  - **SELL**:
    - se stock não existir ou quantidade insuficiente: erro
    - se vender tudo: remove a posição
    - caso contrário: reduz quantidade
  - No final: cria uma transação em `portfolio_transactions`.

---

## 6. Como usar (Passo a passo)
### 6.1 Executar o backend (Node.js)
1. Ir para a pasta `backend`
2. Instalar dependências:
   - `npm install`
3. Garantir a configuração do MongoDB Atlas:
   - deve existir a variável de ambiente **MONGODB_URI**
4. Subir o servidor:
   - `npm start`

O backend corre em **http://localhost:3000** e anuncia os endpoints disponíveis.

### 6.2 Executar o front-end (Angular)
1. Ir para a pasta `portfolio-app`
2. Instalar dependências:
   - `npm install`
3. Subir o Angular dev server:
   - `ng serve`
4. Abrir no browser:
   - `http://localhost:4200/`

### 6.3 Utilização na aplicação
Na interface o utilizador pode:

1. **Adicionar/editar posição**
   - Botão “Negociar Ativo” abre modal de compra/venda
   - Ícone de lápis abre modal de adicionar/editar ação
2. **Comprar/Vender**
   - Preenche ticker, empresa, quantidade, preço e data
   - Ao confirmar, cria transação e atualiza a carteira
3. **Sincronizar cotações**
   - Botão “Carregar Cotações” ou “Sincronizar” chama GET `/api/quotes`
4. **Configurar provider**
   - Painel “Definições de Cotações”
   - Seleciona provider e guarda a config no `localStorage`
5. **Exportar/Importar JSON**
   - Exporta apenas dados úteis da carteira
   - Importa e substitui a coleção no backend

---

## 7. APIs/Ferramentas externas utilizadas
A aplicação oferece suporte a múltiplos providers de cotações, via backend.

### Providers suportados
1. **Finnhub**
   - Endpoint usado: `/api/v1/quote?symbol=...&token=...`
2. **Alpha Vantage**
   - Endpoint usado: `query?function=GLOBAL_QUOTE&symbol=...&apikey=...`
3. **Marketstack**
   - Endpoint usado (EOD): `v1/eod/latest?access_key=...&symbols=...`

### Modo “simulado”
- Se provider for `simulated`, o backend não faz chamadas externas e o front usa `preco_simulado`.

### Fallback (cache)
- Se um provider falhar (erro ou sem dados válidos):
  - o backend usa `preco_simulado` ou `preco_compra`
  - e devolve `fallback=true` para o front marcar a fonte como “Simulado”.

---

## 8. Gráficos e cálculos (como é feito)
### 8.1 KPIs
No `app.ts` são calculados:
- `totalAcquisition`: soma de `quantidade * preco_compra`
- `totalCurrentValue`: soma de `quantidade * cotacaoDia`
- `totalVariationPercent`: % de variação do valor atual versus custo

### 8.2 Tabela de posições
Cada linha usa `stocksCalculated()` para:
- determinar cotação do dia (da resposta de `/api/quotes` ou fallback)
- calcular valor atual e rentabilidade (%)

### 8.3 Donut Chart
- `donutSlices()` cria segmentos proporcionais a `valorAtual / totalCurrentValue`
- Cada segmento usa `stroke-dasharray` e `stroke-dashoffset` para simular o “anel”

### 8.4 Bar Chart (Custo vs Valor Atual)
- `barChartData()` calcula altura normalizada pelo maior valor entre custo e valor atual
- O SVG desenha duas barras por ticker (custo e valor atual)

---

## 9. Organização do Projeto (Pastas)
- `portfolio-app/` → Angular (front-end)
- `backend/` → Node/Express/MongoDB (back-end)
- `docs/` → documentação/relatório (inclui este ficheiro)

---

## 10. Conclusão
O TradeLuucks implementa uma carteira digital com backend REST e MongoDB Atlas, integrando providers externos de cotações com fallback em modo simulado. A aplicação demonstra:

- Arquitetura full-stack (Angular + Node/Express)
- Persistência de dados (MongoDB)
- Integração com APIs externas e tratamento de falhas
- UI reativa com cálculo dinâmico e gráficos em SVG
- Fluxos de negócio de compra/venda com atualização do preço médio

---

## Referências de leitura (ficheiros do repositório)
- `backend/server.js` (endpoints e integração de cotações)
- `backend/models/Stock.js` e `backend/models/Transaction.js` (schemas Mongo)
- `portfolio-app/src/app/app.ts` (estado e lógica da UI)
- `portfolio-app/src/app/services/portfolio.service.ts` (chamadas HTTP)
- `portfolio-app/src/app/app.html` (layout e modais)
- `portfolio_db.sql` (script SQL de apoio)

