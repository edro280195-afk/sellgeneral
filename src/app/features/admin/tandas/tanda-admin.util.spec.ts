import { describe, expect, it } from 'vitest';
import {
  buildPlaceAssignments,
  buildTandaSlots,
  getVerifiedWeekPaidAmount,
} from './tanda-admin.util';
import { TandaParticipantDto, TandaPaymentDto } from '../../../core/models';

function participant(id: string, assignedTurn: number): TandaParticipantDto {
  return {
    id,
    tandaId: 'tanda-1',
    customerId: 1,
    customerName: `Clienta ${id}`,
    assignedTurn,
    isDelivered: false,
    status: 'Active',
    items: [],
  };
}

describe('tanda-admin.util', () => {
  it('coloca participantes en sus lugares y deja huecos vacíos', () => {
    const slots = buildTandaSlots([participant('a', 1), participant('b', 4)], 4);
    expect(slots.map(slot => slot?.id ?? null)).toEqual(['a', null, null, 'b']);
  });

  it('construye asignaciones respetando espacios vacíos movidos', () => {
    const assignments = buildPlaceAssignments([null, participant('a', 1), null, participant('b', 4)]);
    expect(assignments).toEqual([
      { participantId: 'a', assignedTurn: 2 },
      { participantId: 'b', assignedTurn: 4 },
    ]);
  });

  it('suma solo los abonos verificados de la semana indicada', () => {
    const payments: TandaPaymentDto[] = [
      { id: '1', participantId: 'a', weekNumber: 2, amountPaid: 50, penaltyPaid: 0, paymentDate: '2026-01-01', isVerified: true },
      { id: '2', participantId: 'a', weekNumber: 2, amountPaid: 70, penaltyPaid: 0, paymentDate: '2026-01-02', isVerified: true },
      { id: '3', participantId: 'a', weekNumber: 2, amountPaid: 99, penaltyPaid: 0, paymentDate: '2026-01-03', isVerified: false },
      { id: '4', participantId: 'a', weekNumber: 3, amountPaid: 100, penaltyPaid: 0, paymentDate: '2026-01-09', isVerified: true },
    ];
    expect(getVerifiedWeekPaidAmount(payments, 2)).toBe(120);
  });
});
