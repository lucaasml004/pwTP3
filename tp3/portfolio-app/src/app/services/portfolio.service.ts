import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, BehaviorSubject, tap, catchError, throwError } from 'rxjs';
import { Stock, QuotesResponse, APIConfig, Transaction } from '../models/stock.model';

@Injectable({
  providedIn: 'root'
})
export class PortfolioService {
  private stocksSubject = new BehaviorSubject<Stock[]>([]);
  public stocks$ = this.stocksSubject.asObservable();

  private loadingSubject = new BehaviorSubject<boolean>(false);
  public loading$ = this.loadingSubject.asObservable();

  constructor(private http: HttpClient) {}

  // URL base do backend Node.js/Express + MongoDB Atlas
  // O servidor Node corre sempre na porta 3000 (local)
  private getApiUrl(endpoint: string): string {
    return `http://localhost:3000/api/${endpoint}`;
  }

  // Obter configurações de API do localStorage
  public getApiConfig(): APIConfig {
    const saved = localStorage.getItem('degiro_api_config');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // Ignora erro de parse
      }
    }
    // Fallback: Marketstack por padrão com chave fornecida
    return {
      provider: 'marketstack',
      apiKey: '5555671766bb78f0f63716f23d56334b'
    };
  }

  // Guardar configurações no localStorage
  public saveApiConfig(config: APIConfig): void {
    localStorage.setItem('degiro_api_config', JSON.stringify(config));
  }

  // Carregar todas as ações da BD
  public loadStocks(): Observable<Stock[]> {
    this.loadingSubject.next(true);
    const url = this.getApiUrl('stocks');
    return this.http.get<Stock[]>(url).pipe(
      tap(stocks => {
        this.stocksSubject.next(stocks);
        this.loadingSubject.next(false);
      }),
      catchError(err => {
        this.loadingSubject.next(false);
        console.error('Erro ao carregar ações:', err);
        return throwError(() => err);
      })
    );
  }

  // Adicionar ou atualizar uma ação na BD
  public saveStock(stock: Stock): Observable<any> {
    this.loadingSubject.next(true);
    const url = this.getApiUrl('stocks');

    // Se tiver _id ou id (MongoDB ObjectId), atualiza (PUT), senão insere (POST)
    const stockId = stock._id || stock.id;
    if (stockId) {
      return this.http.put<any>(`${url}/${stockId}`, stock).pipe(
        tap(() => this.loadStocks().subscribe()),
        catchError(err => {
          this.loadingSubject.next(false);
          return throwError(() => err);
        })
      );
    } else {
      return this.http.post<any>(url, stock).pipe(
        tap(() => this.loadStocks().subscribe()),
        catchError(err => {
          this.loadingSubject.next(false);
          return throwError(() => err);
        })
      );
    }
  }

  // Apagar uma ação da BD (id é agora MongoDB ObjectId string)
  public deleteStock(id: string): Observable<any> {
    this.loadingSubject.next(true);
    const url = `${this.getApiUrl('stocks')}/${id}`;
    return this.http.delete<any>(url).pipe(
      tap(() => this.loadStocks().subscribe()),
      catchError(err => {
        this.loadingSubject.next(false);
        return throwError(() => err);
      })
    );
  }

  // Importar ações via ficheiro JSON
  public importFromJson(stocks: Stock[]): Observable<any> {
    this.loadingSubject.next(true);
    const url = this.getApiUrl('import');
    return this.http.post<any>(url, stocks).pipe(
      tap(() => this.loadStocks().subscribe()),
      catchError(err => {
        this.loadingSubject.next(false);
        return throwError(() => err);
      })
    );
  }

  // Obter cotações atuais da API (real ou simulada)
  public fetchQuotes(config: APIConfig): Observable<QuotesResponse> {
    this.loadingSubject.next(true);
    const url = this.getApiUrl('quotes');
    
    let params = new HttpParams()
      .set('provider', config.provider)
      .set('key', config.apiKey);

    return this.http.get<QuotesResponse>(url, { params }).pipe(
      tap(() => this.loadingSubject.next(false)),
      catchError(err => {
        this.loadingSubject.next(false);
        console.error('Erro ao buscar cotações:', err);
        return throwError(() => err);
      })
    );
  }

  // Obter histórico de transações
  public loadTransactions(): Observable<Transaction[]> {
    this.loadingSubject.next(true);
    const url = this.getApiUrl('transactions');
    return this.http.get<Transaction[]>(url).pipe(
      tap(() => this.loadingSubject.next(false)),
      catchError(err => {
        this.loadingSubject.next(false);
        console.error('Erro ao carregar transações:', err);
        return throwError(() => err);
      })
    );
  }

  // Registar uma compra ou venda de ações
  public executeTransaction(tx: Transaction): Observable<any> {
    this.loadingSubject.next(true);
    const url = this.getApiUrl('transactions');
    return this.http.post<any>(url, tx).pipe(
      tap(() => {
        // Recarregar stocks e transações após efetuar operação
        this.loadStocks().subscribe();
        this.loadTransactions().subscribe();
      }),
      catchError(err => {
        this.loadingSubject.next(false);
        console.error('Erro ao executar transação:', err);
        return throwError(() => err);
      })
    );
  }
}
