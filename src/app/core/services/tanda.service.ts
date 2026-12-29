import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiMessageDto,
  AddParticipantDto,
  CreateTandaDto,
  RegisterPaymentDto,
  ReplaceTandaParticipantItemsDto,
  TandaDto,
  TandaParticipantDto,
  TandaPaymentDto,
  TandaPaymentProofAdminDto,
  TandaPaymentProofUploadResultDto,
  TandaPlaceAssignmentDto,
  TandaProductDto,
  TandaViewDto,
  TandaWhatsAppReminderDto,
  UpdateTandaDto,
  UpdateTandaParticipantDto,
  UpdateTandaPaymentDto,
  VerifyTandaPaymentDto,
} from '../models';

@Injectable({
  providedIn: 'root',
})
export class TandaService {
  private http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/tanda`;

  // ── Productos de Tanda ──
  getTandaProducts(): Observable<TandaProductDto[]> {
    return this.http.get<TandaProductDto[]>(`${this.base}/products`);
  }

  createProduct(name: string, basePrice = 0, cashPrice?: number): Observable<TandaProductDto> {
    return this.http.post<TandaProductDto>(`${this.base}/products`, { name, basePrice, cashPrice });
  }

  updateProductPrice(productId: string, cashPrice?: number, basePrice?: number): Observable<TandaProductDto> {
    return this.http.put<TandaProductDto>(`${this.base}/products/${productId}/price`, { cashPrice, basePrice });
  }

  // ── Tandas ──
  getTandas(): Observable<TandaDto[]> {
    return this.http.get<TandaDto[]>(this.base);
  }

  getTanda(id: string): Observable<TandaDto> {
    return this.http.get<TandaDto>(`${this.base}/${id}`);
  }

  getPublicTanda(token: string): Observable<TandaViewDto> {
    return this.http.get<TandaViewDto>(`${environment.apiUrl}/public-tanda/${token}`);
  }

  uploadTandaPaymentProof(
    token: string,
    weekNumber: number,
    amountClaimed: number,
    file: File
  ): Observable<TandaPaymentProofUploadResultDto> {
    const formData = new FormData();
    formData.append('weekNumber', String(weekNumber));
    formData.append('amountClaimed', String(amountClaimed));
    formData.append('file', file, file.name);
    return this.http.post<TandaPaymentProofUploadResultDto>(
      `${environment.apiUrl}/public-tanda/${token}/payment-proofs`,
      formData
    );
  }

  getPaymentProofs(tandaId: string, status = 'Pending'): Observable<TandaPaymentProofAdminDto[]> {
    return this.http.get<TandaPaymentProofAdminDto[]>(`${this.base}/${tandaId}/payment-proofs`, {
      params: { status },
    });
  }

  reviewPaymentProof(
    proofId: string,
    approve: boolean,
    rejectionReason?: string
  ): Observable<TandaPaymentProofAdminDto> {
    return this.http.post<TandaPaymentProofAdminDto>(`${this.base}/payment-proofs/${proofId}/review`, {
      approve,
      rejectionReason,
    });
  }

  createTanda(dto: CreateTandaDto): Observable<TandaDto> {
    return this.http.post<TandaDto>(this.base, dto);
  }

  updateTanda(id: string, dto: UpdateTandaDto): Observable<TandaDto> {
    return this.http.put<TandaDto>(`${this.base}/${id}`, dto);
  }

  // ── Participantes ──
  addParticipant(dto: AddParticipantDto): Observable<TandaParticipantDto> {
    return this.http.post<TandaParticipantDto>(`${this.base}/participants`, dto);
  }

  updateParticipant(
    participantId: string,
    dto: UpdateTandaParticipantDto
  ): Observable<TandaParticipantDto> {
    return this.http.put<TandaParticipantDto>(`${this.base}/participants/${participantId}`, dto);
  }

  replaceParticipantItems(
    participantId: string,
    dto: ReplaceTandaParticipantItemsDto
  ): Observable<ApiMessageDto> {
    return this.http.put<ApiMessageDto>(`${this.base}/participants/${participantId}/items`, dto);
  }

  updateParticipantTurn(participantId: string, newTurn: number): Observable<ApiMessageDto> {
    return this.http.patch<ApiMessageDto>(`${this.base}/participants/${participantId}/turn`, { newTurn });
  }

  updateParticipantVariant(participantId: string, variant: string): Observable<ApiMessageDto> {
    return this.http.patch<ApiMessageDto>(`${this.base}/participants/${participantId}/variant`, { variant });
  }

  confirmParticipantDelivery(participantId: string): Observable<ApiMessageDto> {
    return this.http.patch<ApiMessageDto>(`${this.base}/participants/${participantId}/confirm-delivery`, {});
  }

  removeParticipant(participantId: string): Observable<ApiMessageDto> {
    return this.http.delete<ApiMessageDto>(`${this.base}/participants/${participantId}`);
  }

  // ── Pagos ──
  registerPayment(dto: RegisterPaymentDto): Observable<TandaPaymentDto> {
    return this.http.post<TandaPaymentDto>(`${this.base}/payments`, dto);
  }

  updatePayment(paymentId: string, dto: UpdateTandaPaymentDto): Observable<TandaPaymentDto> {
    return this.http.put<TandaPaymentDto>(`${this.base}/payments/${paymentId}`, dto);
  }

  verifyPayment(paymentId: string, dto: VerifyTandaPaymentDto): Observable<TandaPaymentDto> {
    return this.http.patch<TandaPaymentDto>(`${this.base}/payments/${paymentId}/verification`, dto);
  }

  deletePayment(paymentId: string): Observable<ApiMessageDto> {
    return this.http.delete<ApiMessageDto>(`${this.base}/payments/${paymentId}`);
  }

  // ── Operaciones Especiales ──
  getSundayDelivery(tandaId: string): Observable<TandaParticipantDto> {
    return this.http.get<TandaParticipantDto>(`${this.base}/${tandaId}/sunday-delivery`);
  }

  processPenalties(tandaId: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.base}/${tandaId}/process-penalties`, {});
  }

  reorderParticipants(tandaId: string, participantIds: string[]): Observable<ApiMessageDto> {
    return this.http.post<ApiMessageDto>(`${this.base}/${tandaId}/reorder`, { participantIds });
  }

  updatePlaces(tandaId: string, assignments: TandaPlaceAssignmentDto[]): Observable<ApiMessageDto> {
    return this.http.put<ApiMessageDto>(`${this.base}/${tandaId}/places`, { assignments });
  }

  getWhatsAppReminder(participantId: string, weekNumber?: number): Observable<TandaWhatsAppReminderDto> {
    const params: Record<string, string> = weekNumber ? { weekNumber: weekNumber.toString() } : {};
    return this.http.get<TandaWhatsAppReminderDto>(`${this.base}/participants/${participantId}/whatsapp-reminder`, { params });
  }

  drawTurns(tandaId: string): Observable<TandaDto> {
    return this.http.post<TandaDto>(`${this.base}/${tandaId}/draw-turns`, {});
  }
}
