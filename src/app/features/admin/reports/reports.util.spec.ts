import { describe, expect, it } from 'vitest';
import { OrderPaymentDto, OrderSummaryDto } from '../../../core/models';
import {
  applyQuickPaymentToOrder,
  computeCollectionRate,
  computeDatePresetRange,
  computeGrowthPct,
  computeMonthlyGoalProgress,
  detectActivePreset,
  filterAndSortUnpaidOrders,
  formatMinutesLabel,
  formatOrderFolio,
  isOrderDeliveredUnpaid,
  normalizeMonthlyGoalInput
} from './reports.util';

function makeOrder(overrides: Partial<OrderSummaryDto> = {}): OrderSummaryDto {
  return {
    id: 10,
    orderNumber: 42,
    clientName: 'María López',
    status: 'Pending',
    total: 500,
    link: 'https://app.nenisapp.com/o/abc',
    itemsCount: 2,
    orderType: 'Delivery',
    createdAt: '2026-04-10T15:00:00Z',
    type: 'Frecuente',
    subtotal: 440,
    shippingCost: 60,
    accessToken: 'abc',
    expiresAt: '2026-04-17T15:00:00Z',
    items: [],
    payments: [],
    amountPaid: 0,
    balanceDue: 500,
    advancePayment: 0,
    ...overrides
  };
}

describe('reports.util', () => {
  describe('date presets', () => {
    const fixedNow = new Date(2026, 3, 15, 14, 30, 0); // Miércoles 15 de abril 2026

    it('computes hoy, semana, mes, mesPasado and 30dias accurately in local time', () => {
      expect(computeDatePresetRange('hoy', fixedNow)).toEqual({
        start: '2026-04-15',
        end: '2026-04-15'
      });
      expect(computeDatePresetRange('semana', fixedNow)).toEqual({
        start: '2026-04-13',
        end: '2026-04-15'
      });
      expect(computeDatePresetRange('mes', fixedNow)).toEqual({
        start: '2026-04-01',
        end: '2026-04-15'
      });
      expect(computeDatePresetRange('mesPasado', fixedNow)).toEqual({
        start: '2026-03-01',
        end: '2026-03-31'
      });
      expect(computeDatePresetRange('30dias', fixedNow)).toEqual({
        start: '2026-03-17',
        end: '2026-04-15'
      });
    });

    it('starts semana on Monday when today is Sunday', () => {
      const sunday = new Date(2026, 3, 19, 10, 0, 0);
      expect(computeDatePresetRange('semana', sunday)).toEqual({
        start: '2026-04-13',
        end: '2026-04-19'
      });
    });

    it('detects matching preset or falls back to custom', () => {
      expect(detectActivePreset('2026-04-01', '2026-04-15', fixedNow)).toBe('mes');
      expect(detectActivePreset('2026-04-02', '2026-04-15', fixedNow)).toBe('custom');
    });
  });

  describe('KPI calculations', () => {
    it('computes growth pct and handles zero previous safely', () => {
      expect(computeGrowthPct(1500, 1000)).toBe(50);
      expect(computeGrowthPct(750, 1000)).toBe(-25);
      expect(computeGrowthPct(500, 0)).toBe(0);
    });

    it('computes collection rate safely', () => {
      expect(computeCollectionRate(800, 1000)).toBe(80);
      expect(computeCollectionRate(0, 0)).toBe(0);
      expect(computeCollectionRate(250, 0)).toBe(100);
    });

    it('computes monthly goal progress and normalizes user input', () => {
      expect(computeMonthlyGoalProgress(25000, 50000)).toEqual({
        pct: 50,
        remaining: 25000,
        achieved: false
      });
      expect(computeMonthlyGoalProgress(60000, 50000)).toEqual({
        pct: 100,
        remaining: 0,
        achieved: true
      });
      expect(normalizeMonthlyGoalInput('$45,000')).toBe(45000);
      expect(normalizeMonthlyGoalInput(-100)).toBe(0);
    });

    it('formats durations cleanly', () => {
      expect(formatMinutesLabel(0)).toBe('—');
      expect(formatMinutesLabel(42.4)).toBe('42 min');
      expect(formatMinutesLabel(120)).toBe('2 h');
      expect(formatMinutesLabel(95)).toBe('1 h 35 m');
    });
  });

  describe('Por Cobrar filtering, sorting and quick payment', () => {
    const deliveredLow = makeOrder({
      id: 1,
      orderNumber: 101,
      clientName: 'Sofía Ramírez',
      status: 'Delivered',
      balanceDue: 220,
      createdAt: '2026-04-12T10:00:00Z'
    });
    const pendingHigh = makeOrder({
      id: 2,
      orderNumber: 102,
      clientName: 'Ana Martínez',
      clientPhone: '8671234567',
      status: 'Confirmed',
      balanceDue: 950,
      createdAt: '2026-04-08T10:00:00Z'
    });
    const deliveredHigh = makeOrder({
      id: 3,
      orderNumber: 103,
      clientName: 'Lucía Gómez',
      status: 'Delivered',
      balanceDue: 680,
      createdAt: '2026-04-11T10:00:00Z'
    });

    it('prioritizes delivered unpaid orders first when sorted by urgentes', () => {
      const sorted = filterAndSortUnpaidOrders(
        [pendingHigh, deliveredLow, deliveredHigh],
        '',
        'todos',
        'urgentes'
      );
      expect(sorted.map(o => o.id)).toEqual([3, 1, 2]);
    });

    it('filters by entregados, proceso, accents, phone and folio', () => {
      expect(
        filterAndSortUnpaidOrders([pendingHigh, deliveredLow, deliveredHigh], '', 'entregados', 'mayor')
          .map(o => o.id)
      ).toEqual([3, 1]);

      expect(
        filterAndSortUnpaidOrders([pendingHigh, deliveredLow, deliveredHigh], 'sofia', 'todos', 'urgentes')
          .map(o => o.id)
      ).toEqual([1]);

      expect(
        filterAndSortUnpaidOrders([pendingHigh, deliveredLow, deliveredHigh], '#102', 'todos', 'urgentes')
          .map(o => o.id)
      ).toEqual([2]);

      expect(
        filterAndSortUnpaidOrders([pendingHigh, deliveredLow, deliveredHigh], '867123', 'proceso', 'antiguos')
          .map(o => o.id)
      ).toEqual([2]);
    });

    it('applies full and partial payments immutably and clears deliveredWithoutPayment when settled', () => {
      const unpaidDelivered = makeOrder({
        id: 7,
        total: 400,
        amountPaid: 100,
        balanceDue: 300,
        status: 'Delivered',
        deliveredWithoutPayment: true
      });

      const partialPayment: OrderPaymentDto = {
        id: 91,
        orderId: 7,
        amount: 100,
        method: 'Efectivo',
        date: '2026-04-15T12:00:00Z',
        registeredBy: 'Admin'
      };
      const afterPartial = applyQuickPaymentToOrder(unpaidDelivered, partialPayment);
      expect(afterPartial.fullyPaid).toBe(false);
      expect(afterPartial.updatedOrder.amountPaid).toBe(200);
      expect(afterPartial.updatedOrder.balanceDue).toBe(200);
      expect(afterPartial.updatedOrder.deliveredWithoutPayment).toBe(true);

      const finalPayment: OrderPaymentDto = {
        id: 92,
        orderId: 7,
        amount: 200,
        method: 'Transferencia',
        date: '2026-04-15T12:05:00Z',
        registeredBy: 'Admin'
      };
      const afterFull = applyQuickPaymentToOrder(afterPartial.updatedOrder, finalPayment);
      expect(afterFull.fullyPaid).toBe(true);
      expect(afterFull.updatedOrder.amountPaid).toBe(400);
      expect(afterFull.updatedOrder.balanceDue).toBe(0);
      expect(afterFull.updatedOrder.deliveredWithoutPayment).toBe(false);
      expect(isOrderDeliveredUnpaid(afterFull.updatedOrder)).toBe(false);
      expect(formatOrderFolio(unpaidDelivered)).toBe('#42');
    });
  });
});
