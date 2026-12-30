import { OrderPaymentDto, OrderSummaryDto } from '../../../core/models';
import { AppIconName } from '../../../shared/components/app-icon/app-icon.registry';

export type DatePresetKey = 'hoy' | 'semana' | 'mes' | 'mesPasado' | '30dias' | 'custom';
export type UnpaidFilterKey = 'todos' | 'entregados' | 'proceso';
export type UnpaidSortKey = 'urgentes' | 'mayor' | 'antiguos';
export type QuickPaymentMethod = 'Efectivo' | 'Transferencia' | 'Tarjeta' | 'Depósito';

export interface DateRangeSelection {
  start: string;
  end: string;
}

export interface MonthlyGoalProgress {
  pct: number;
  remaining: number;
  achieved: boolean;
}

export const QUICK_PAYMENT_METHODS: ReadonlyArray<{
  value: QuickPaymentMethod;
  label: string;
  shortLabel: string;
  icon: AppIconName;
}> = [
  { value: 'Efectivo', label: 'Efectivo', shortLabel: 'Efectivo', icon: 'banknote' },
  { value: 'Transferencia', label: 'Transferencia', shortLabel: 'Transf.', icon: 'landmark' },
  { value: 'Tarjeta', label: 'Tarjeta', shortLabel: 'Tarjeta', icon: 'credit-card' },
  { value: 'Depósito', label: 'Depósito', shortLabel: 'Depósito', icon: 'receipt' }
];

export const DATE_PRESETS: ReadonlyArray<{ id: Exclude<DatePresetKey, 'custom'>; label: string }> = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: 'Esta semana' },
  { id: 'mes', label: 'Este mes' },
  { id: 'mesPasado', label: 'Mes pasado' },
  { id: '30dias', label: '30 días' }
];

/**
 * Formatea una fecha local como YYYY-MM-DD sin desfases de zona horaria UTC.
 */
export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Calcula un rango de fechas YYYY-MM-DD en horario local según un preset rápido.
 */
export function computeDatePresetRange(
  preset: Exclude<DatePresetKey, 'custom'>,
  now: Date = new Date()
): DateRangeSelection {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (preset) {
    case 'hoy':
      return { start: formatLocalDate(today), end: formatLocalDate(today) };

    case 'semana': {
      // Semana inicia en lunes (0 = domingo → retrocede 6 días).
      const dayOfWeek = today.getDay();
      const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - diffToMonday);
      return { start: formatLocalDate(monday), end: formatLocalDate(today) };
    }

    case 'mes': {
      const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      return { start: formatLocalDate(firstOfMonth), end: formatLocalDate(today) };
    }

    case 'mesPasado': {
      const firstOfPrev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lastOfPrev = new Date(today.getFullYear(), today.getMonth(), 0);
      return { start: formatLocalDate(firstOfPrev), end: formatLocalDate(lastOfPrev) };
    }

    case '30dias': {
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
      return { start: formatLocalDate(start), end: formatLocalDate(today) };
    }
  }
}

/**
 * Detecta qué preset coincide con un rango actual o retorna 'custom'.
 */
export function detectActivePreset(start: string, end: string, now: Date = new Date()): DatePresetKey {
  for (const preset of DATE_PRESETS) {
    const range = computeDatePresetRange(preset.id, now);
    if (range.start === start && range.end === end) {
      return preset.id;
    }
  }
  return 'custom';
}

export function computeGrowthPct(current: number, previous: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) {
    return 0;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function computeCollectionRate(collected: number, revenue: number): number {
  const safeCollected = Math.max(0, Number.isFinite(collected) ? collected : 0);
  const safeRevenue = Math.max(0, Number.isFinite(revenue) ? revenue : 0);
  if (safeRevenue <= 0) {
    return safeCollected > 0 ? 100 : 0;
  }
  return Math.round((safeCollected / safeRevenue) * 100);
}

export function computeMonthlyGoalProgress(collected: number, goal: number): MonthlyGoalProgress {
  const safeCollected = Math.max(0, Number.isFinite(collected) ? collected : 0);
  const safeGoal = Math.max(0, Number.isFinite(goal) ? goal : 0);
  if (safeGoal <= 0) {
    return { pct: 0, remaining: 0, achieved: false };
  }
  const pct = Math.min(100, Math.round((safeCollected / safeGoal) * 1000) / 10);
  const remaining = Math.max(0, Math.round((safeGoal - safeCollected) * 100) / 100);
  return {
    pct,
    remaining,
    achieved: safeCollected >= safeGoal
  };
}

export function normalizeMonthlyGoalInput(raw: string | number | null | undefined): number {
  if (raw === null || raw === undefined) return 0;
  const parsed = typeof raw === 'number' ? raw : Number(String(raw).replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(100_000_000, Math.round(parsed));
}

export function formatOrderFolio(order: Pick<OrderSummaryDto, 'id' | 'orderNumber'>): string {
  const visible = order.orderNumber && order.orderNumber > 0 ? order.orderNumber : order.id;
  return `#${visible}`;
}

export function isOrderDeliveredUnpaid(order: Pick<OrderSummaryDto, 'status' | 'balanceDue' | 'deliveredWithoutPayment'>): boolean {
  return (order.status || '').toLowerCase() === 'delivered'
    && ((order.balanceDue ?? 0) > 0.01 || !!order.deliveredWithoutPayment);
}

function normalizeSearch(value: string | null | undefined): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterAndSortUnpaidOrders(
  orders: readonly OrderSummaryDto[],
  query: string,
  filter: UnpaidFilterKey,
  sort: UnpaidSortKey
): OrderSummaryDto[] {
  const q = normalizeSearch(query);
  const qNumeric = q.startsWith('#') ? q.slice(1) : q;

  const filtered = orders.filter(order => {
    const isDelivered = (order.status || '').toLowerCase() === 'delivered';
    if (filter === 'entregados' && !isDelivered) return false;
    if (filter === 'proceso' && isDelivered) return false;

    if (!q) return true;

    const nameMatch = normalizeSearch(order.clientName).includes(q);
    const phoneMatch = normalizeSearch(order.clientPhone).includes(q);
    const periodMatch = normalizeSearch(order.salesPeriodName).includes(q);
    const idMatch = String(order.id).includes(qNumeric)
      || (order.orderNumber != null && String(order.orderNumber).includes(qNumeric));

    return nameMatch || phoneMatch || periodMatch || idMatch;
  });

  return [...filtered].sort((a, b) => {
    if (sort === 'mayor') {
      return (b.balanceDue || 0) - (a.balanceDue || 0);
    }
    if (sort === 'antiguos') {
      return Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '');
    }

    // 'urgentes': Entregados sin cobrar primero, luego mayor saldo, luego más antiguos.
    const aDelivered = (a.status || '').toLowerCase() === 'delivered' ? 1 : 0;
    const bDelivered = (b.status || '').toLowerCase() === 'delivered' ? 1 : 0;
    if (aDelivered !== bDelivered) return bDelivered - aDelivered;

    const balanceDiff = (b.balanceDue || 0) - (a.balanceDue || 0);
    if (Math.abs(balanceDiff) > 0.01) return balanceDiff;

    return Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '');
  });
}

/**
 * Aplica de forma inmutable un pago recién registrado sobre un pedido de "Por Cobrar"
 * para refrescar la UI inmediatamente sin esperar otra ida completa al servidor.
 */
export function applyQuickPaymentToOrder(
  order: OrderSummaryDto,
  payment: OrderPaymentDto
): { updatedOrder: OrderSummaryDto; fullyPaid: boolean } {
  const nextPayments = [...(order.payments ?? []), payment];
  const nextAmountPaid = Math.round(((order.amountPaid || 0) + (payment.amount || 0)) * 100) / 100;
  const nextBalanceDue = Math.max(0, Math.round(((order.total || 0) - nextAmountPaid) * 100) / 100);
  const fullyPaid = nextBalanceDue <= 0.01;

  const updatedOrder: OrderSummaryDto = {
    ...order,
    payments: nextPayments,
    amountPaid: nextAmountPaid,
    balanceDue: fullyPaid ? 0 : nextBalanceDue,
    deliveredWithoutPayment: fullyPaid ? false : order.deliveredWithoutPayment
  };

  return { updatedOrder, fullyPaid };
}

export function formatMinutesLabel(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '—';
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem === 0 ? `${hours} h` : `${hours} h ${rem} m`;
}

export function formatOrderStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    Pending: 'Pendiente',
    Confirmed: 'Confirmado',
    Shipped: 'Empacado',
    InRoute: 'En ruta',
    Delivered: 'Entregado',
    NotDelivered: 'No entregado',
    Postponed: 'Pospuesto',
    Canceled: 'Cancelado',
    Cancelled: 'Cancelado'
  };
  return labels[status] || status || 'Sin estado';
}
