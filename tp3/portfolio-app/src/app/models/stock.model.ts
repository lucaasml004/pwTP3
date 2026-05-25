export interface Stock {
  _id?: string;        // MongoDB ObjectId (campo nativo)
  id?: string;         // Alias do _id exposto pelo Mongoose (toJSON transform)
  ticker: string;
  empresa: string;
  data_compra: string; // Formato YYYY-MM-DD
  quantidade: number;
  preco_compra: number;
  preco_simulado?: number; // Cotação simulada para testes/offline
}

export interface QuoteData {
  price: number;
  fallback: boolean;
  error: string | null;
}

export interface QuotesResponse {
  success: boolean;
  provider: string;
  quotes: {
    [ticker: string]: QuoteData;
  };
}

export interface APIConfig {
  provider: 'simulated' | 'finnhub' | 'alphavantage' | 'marketstack';
  apiKey: string;
}

export interface Transaction {
  _id?: string;
  id?: string;
  ticker: string;
  empresa: string;
  tipo: 'BUY' | 'SELL';
  quantidade: number;
  preco: number;
  data: string; // YYYY-MM-DD
}
