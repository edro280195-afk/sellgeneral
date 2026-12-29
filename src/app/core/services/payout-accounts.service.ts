import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CreatePayoutAccountRequest,
  PayoutAccountDto,
  UpdatePayoutAccountRequest,
} from '../models';

@Injectable({ providedIn: 'root' })
export class PayoutAccountsService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl}/business/payout-accounts`;

  getAccounts(): Observable<PayoutAccountDto[]> {
    return this.http.get<PayoutAccountDto[]>(this.endpoint);
  }

  createAccount(request: CreatePayoutAccountRequest): Observable<PayoutAccountDto> {
    return this.http.post<PayoutAccountDto>(this.endpoint, request);
  }

  updateAccount(id: number, request: UpdatePayoutAccountRequest): Observable<PayoutAccountDto> {
    return this.http.put<PayoutAccountDto>(`${this.endpoint}/${id}`, request);
  }

  deleteAccount(id: number): Observable<void> {
    return this.http.delete<void>(`${this.endpoint}/${id}`);
  }
}
