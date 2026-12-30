import { CommonModule, CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EChartsOption } from 'echarts';
import { NgxEchartsDirective } from 'ngx-echarts';
import { AiInsight, OrderSummaryDto, ReportDto, SalesPeriodDto } from '../../../core/models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  copyMessageToClipboard,
  MessageShareChannel,
  MessageShareRequest,
  openWhatsAppShare,
  shareMessageToMessenger
} from '../../../core/utils/message-sharing.util';
import { buildPaymentReminderMessage } from '../../../core/utils/order-message.util';
import { MessageShareDialogComponent } from '../../../shared/components/message-share-dialog/message-share-dialog.component';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../../shared/components/app-icon/app-icon.registry';
import { OldOrdersReportComponent } from './old-orders-report.component';
import {
  applyQuickPaymentToOrder,
  computeCollectionRate,
  computeDatePresetRange,
  computeGrowthPct,
  computeMonthlyGoalProgress,
  DATE_PRESETS,
  DatePresetKey,
  detectActivePreset,
  filterAndSortUnpaidOrders,
  formatLocalDate,
  formatMinutesLabel,
  formatOrderFolio,
  formatOrderStatusLabel,
  isOrderDeliveredUnpaid,
  normalizeMonthlyGoalInput,
  QUICK_PAYMENT_METHODS,
  QuickPaymentMethod,
  UnpaidFilterKey,
  UnpaidSortKey
} from './reports.util';

export type ReportTabId = 'resumen' | 'porCobrar' | 'financiero' | 'operativo' | 'clientes' | 'antiguos';

interface PendingOrderAction {
  type: 'cancel' | 'delete';
  order: OrderSummaryDto;
}

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    CurrencyPipe,
    DecimalPipe,
    DatePipe,
    NgxEchartsDirective,
    MessageShareDialogComponent,
    OldOrdersReportComponent,
    AppIconComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.css'
})
export class ReportsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly tabs: ReadonlyArray<{ id: ReportTabId; label: string; icon: AppIconName }> = [
    { id: 'resumen', label: 'Resumen', icon: 'gem' },
    { id: 'porCobrar', label: 'Por Cobrar', icon: 'wallet' },
    { id: 'financiero', label: 'Finanzas', icon: 'coins' },
    { id: 'operativo', label: 'Operativo', icon: 'truck' },
    { id: 'clientes', label: 'Clientas', icon: 'crown' },
    { id: 'antiguos', label: 'Antiguos', icon: 'broom' }
  ];

  readonly datePresets = DATE_PRESETS;
  readonly paymentMethods = QUICK_PAYMENT_METHODS;

  activeTab = signal<ReportTabId>('resumen');
  loading = signal(false);
  reportError = signal('');
  exportingExcel = signal(false);
  data = signal<ReportDto | null>(null);

  // Fechas y Cortes de venta
  startDate = '';
  endDate = '';
  activePreset = signal<DatePresetKey>('mes');
  showCustomDates = signal(false);
  salesPeriods = signal<SalesPeriodDto[]>([]);
  selectedPeriodId = signal<number | null>(null);

  // Meta opcional del periodo (persistida por negocio)
  monthlyGoal = signal(0);
  editingGoal = signal(false);
  goalDraft: string | number = '';

  // Gemini IA
  insights = signal<AiInsight[] | null>(null);
  loadingInsights = signal(false);
  showGeminiModal = signal(false);

  // Por Cobrar
  unpaidOrders = signal<OrderSummaryDto[]>([]);
  loadingUnpaid = signal(false);
  searchUnpaid = signal('');
  unpaidStatusFilter = signal<UnpaidFilterKey>('todos');
  unpaidSort = signal<UnpaidSortKey>('urgentes');
  unpaidPeriodId = signal<number | null>(null);
  shareRequest = signal<MessageShareRequest | null>(null);

  // Cobro rápido desde Por Cobrar
  collectingOrder = signal<OrderSummaryDto | null>(null);
  collectMode = signal<'full' | 'partial'>('full');
  collectMethod = signal<QuickPaymentMethod>('Efectivo');
  collectAmount = 0;
  collectDate = '';
  collectNotes = '';
  savingPayment = signal(false);

  // Confirmación cancelar / eliminar
  pendingOrderAction = signal<PendingOrderAction | null>(null);
  executingOrderAction = signal(false);

  // ECharts options
  ordersTendencyOption: EChartsOption = {};
  paymentPieOption: EChartsOption = {};
  billedVsCollectedOption: EChartsOption = {};
  operationalLineOption: EChartsOption = {};
  topProductsOption: EChartsOption = {};
  supplierChartOption: EChartsOption = {};

  // ── Computeds ──

  readonly usesDateRangeTab = computed(() => {
    const tab = this.activeTab();
    return tab === 'resumen' || tab === 'financiero' || tab === 'operativo' || tab === 'clientes';
  });

  readonly headerSubtitle = computed(() => {
    const tab = this.activeTab();
    if (tab === 'porCobrar') {
      const count = this.unpaidOrders().length;
      return count === 0
        ? 'Sin saldos pendientes por cobrar'
        : `${count} pedido${count === 1 ? '' : 's'} con saldo pendiente`;
    }
    if (tab === 'antiguos') {
      return 'Limpieza y respaldo de pedidos con más de 1 mes';
    }
    const periodId = this.selectedPeriodId();
    if (periodId !== null) {
      const period = this.salesPeriods().find(p => p.id === periodId);
      if (period) return `Corte activo: ${period.name}`;
    }
    if (this.startDate && this.endDate) {
      return `Del ${this.startDate} al ${this.endDate}`;
    }
    return 'Resumen claro de ventas, cobros y entregas';
  });

  readonly revenueGrowth = computed(() => {
    const d = this.data();
    if (!d) return 0;
    return computeGrowthPct(d.totalRevenue, d.prevPeriodRevenue ?? 0);
  });

  readonly collectionRate = computed(() => {
    const d = this.data();
    if (!d) return 0;
    return computeCollectionRate(d.totalCollected, d.totalRevenue);
  });

  readonly goalProgress = computed(() => {
    const d = this.data();
    return computeMonthlyGoalProgress(d?.totalCollected ?? 0, this.monthlyGoal());
  });

  readonly successRingDashOffset = computed(() => {
    const rate = Math.max(0, Math.min(100, this.data()?.successRate ?? 0));
    return 314.16 - (314.16 * rate) / 100;
  });

  readonly deliverySharePct = computed(() => {
    const d = this.data();
    if (!d) return 0;
    const total = d.deliveryOrders + d.pickUpOrders;
    return total > 0 ? Math.round((d.deliveryOrders / total) * 100) : 0;
  });

  readonly pickupSharePct = computed(() => {
    const d = this.data();
    if (!d) return 0;
    const total = d.deliveryOrders + d.pickUpOrders;
    return total > 0 ? Math.max(0, 100 - this.deliverySharePct()) : 0;
  });

  readonly paymentBreakdown = computed((): ReadonlyArray<{
    label: string;
    icon: AppIconName;
    amount: number;
    count: number;
    pct: number;
    barClass: string;
  }> => {
    const d = this.data();
    if (!d) return [];
    const total = d.totalCollected > 0 ? d.totalCollected : 1;
    return [
      {
        label: 'Efectivo',
        icon: 'banknote',
        amount: d.cashAmount,
        count: d.cashOrders,
        pct: Math.round((d.cashAmount / total) * 100),
        barClass: 'bg-emerald-500'
      },
      {
        label: 'Transferencia',
        icon: 'landmark',
        amount: d.transferAmount,
        count: d.transferOrders,
        pct: Math.round((d.transferAmount / total) * 100),
        barClass: 'bg-sky-500'
      },
      {
        label: 'Tarjeta, depósito y otros',
        icon: 'credit-card',
        amount: d.depositAmount,
        count: d.depositOrders,
        pct: Math.round((d.depositAmount / total) * 100),
        barClass: 'bg-violet-500'
      }
    ];
  });

  readonly unpaidTotal = computed(() =>
    this.unpaidOrders().reduce((sum, o) => sum + Math.max(0, o.balanceDue ?? 0), 0)
  );

  readonly unpaidDeliveredCount = computed(() =>
    this.unpaidOrders().filter(o => isOrderDeliveredUnpaid(o)).length
  );

  readonly unpaidDeliveredAmount = computed(() =>
    this.unpaidOrders()
      .filter(o => isOrderDeliveredUnpaid(o))
      .reduce((sum, o) => sum + Math.max(0, o.balanceDue ?? 0), 0)
  );

  readonly unpaidInProgressCount = computed(() =>
    this.unpaidOrders().filter(o => !isOrderDeliveredUnpaid(o)).length
  );

  readonly unpaidInProgressAmount = computed(() =>
    this.unpaidOrders()
      .filter(o => !isOrderDeliveredUnpaid(o))
      .reduce((sum, o) => sum + Math.max(0, o.balanceDue ?? 0), 0)
  );

  readonly filteredUnpaid = computed(() =>
    filterAndSortUnpaidOrders(
      this.unpaidOrders(),
      this.searchUnpaid(),
      this.unpaidStatusFilter(),
      this.unpaidSort()
    )
  );

  ngOnInit(): void {
    const initialRange = computeDatePresetRange('mes');
    this.startDate = initialRange.start;
    this.endDate = initialRange.end;
    this.activePreset.set('mes');
    this.collectDate = formatLocalDate(new Date());

    this.restoreMonthlyGoal();

    const tabParam = this.route.snapshot.queryParamMap.get('tab');
    if (this.isValidTab(tabParam)) {
      this.activeTab.set(tabParam);
    }

    this.loadSalesPeriods();
    this.loadReport();
    this.loadUnpaid();
  }

  // ── Navegación y filtros ──

  selectTab(tab: ReportTabId): void {
    this.activeTab.set(tab);
  }

  applyPreset(preset: Exclude<DatePresetKey, 'custom'>): void {
    const range = computeDatePresetRange(preset);
    this.startDate = range.start;
    this.endDate = range.end;
    this.selectedPeriodId.set(null);
    this.activePreset.set(preset);
    this.showCustomDates.set(false);
    this.insights.set(null);
    this.loadReport();
  }

  toggleCustomDates(): void {
    this.showCustomDates.update(v => !v);
  }

  onCustomDateChange(): void {
    if (!this.startDate || !this.endDate) return;
    if (this.startDate > this.endDate) {
      const swap = this.startDate;
      this.startDate = this.endDate;
      this.endDate = swap;
    }
    this.selectedPeriodId.set(null);
    this.activePreset.set(detectActivePreset(this.startDate, this.endDate));
    this.insights.set(null);
    this.loadReport();
  }

  onSalesPeriodChange(periodId: number | null): void {
    this.selectedPeriodId.set(periodId);
    this.insights.set(null);
    if (periodId === null) {
      this.applyPreset('mes');
      return;
    }
    const period = this.salesPeriods().find(p => p.id === periodId);
    if (!period) return;
    this.startDate = period.startDate.slice(0, 10);
    this.endDate = period.endDate.slice(0, 10);
    this.activePreset.set('custom');
    this.loadReport();
  }

  onUnpaidPeriodChange(periodId: number | null): void {
    this.unpaidPeriodId.set(periodId);
    this.loadUnpaid();
  }

  resetUnpaidFilters(): void {
    this.searchUnpaid.set('');
    this.unpaidStatusFilter.set('todos');
    if (this.unpaidPeriodId() !== null) {
      this.unpaidPeriodId.set(null);
      this.loadUnpaid();
    }
  }

  goToUnpaidDelivered(): void {
    this.unpaidStatusFilter.set('entregados');
    this.unpaidSort.set('urgentes');
    this.activeTab.set('porCobrar');
  }

  refreshAll(): void {
    this.insights.set(null);
    this.loadReport();
    this.loadUnpaid();
  }

  onOldOrdersChanged(): void {
    this.loadReport(true);
    this.loadUnpaid(true);
  }

  // ── Carga de datos ──

  private loadSalesPeriods(): void {
    this.api.getSalesPeriods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: periods => this.salesPeriods.set(periods ?? []),
        error: () => this.salesPeriods.set([])
      });
  }

  loadReport(silent = false): void {
    if (!this.startDate || !this.endDate) return;
    if (!silent) {
      this.loading.set(true);
      this.reportError.set('');
    }

    this.api.getReports(this.startDate, this.endDate)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: report => {
          this.data.set(report);
          this.buildCharts(report);
          this.loading.set(false);
        },
        error: () => {
          if (!silent) {
            this.reportError.set('No pudimos cargar los datos del reporte. Revisa tu conexión e intenta de nuevo.');
            this.loading.set(false);
          }
        }
      });
  }

  loadUnpaid(silent = false): void {
    if (!silent) {
      this.loadingUnpaid.set(true);
    }

    this.api.getUnpaidOrders(this.unpaidPeriodId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: orders => {
          this.unpaidOrders.set(orders ?? []);
          this.loadingUnpaid.set(false);
        },
        error: () => {
          this.loadingUnpaid.set(false);
          if (!silent) {
            this.toast.error('No se pudieron cargar las cuentas por cobrar.');
          }
        }
      });
  }

  // ── Cobro rápido desde Por Cobrar ──

  openQuickCollect(order: OrderSummaryDto): void {
    if ((order.balanceDue ?? 0) <= 0) return;
    this.collectingOrder.set(order);
    this.collectMode.set('full');
    this.collectMethod.set('Efectivo');
    this.collectAmount = Math.round((order.balanceDue ?? 0) * 100) / 100;
    this.collectDate = formatLocalDate(new Date());
    this.collectNotes = '';
  }

  closeQuickCollect(): void {
    if (this.savingPayment()) return;
    this.collectingOrder.set(null);
  }

  setCollectMode(mode: 'full' | 'partial'): void {
    this.collectMode.set(mode);
    const order = this.collectingOrder();
    if (order && mode === 'full') {
      this.collectAmount = Math.round((order.balanceDue ?? 0) * 100) / 100;
    }
  }

  effectiveCollectAmount(): number {
    const order = this.collectingOrder();
    if (!order) return 0;
    if (this.collectMode() === 'full') {
      return Math.round((order.balanceDue ?? 0) * 100) / 100;
    }
    const val = Number(this.collectAmount);
    return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
  }

  canConfirmQuickCollect(): boolean {
    const order = this.collectingOrder();
    if (!order) return false;
    const amount = this.effectiveCollectAmount();
    return amount > 0 && amount <= (order.balanceDue ?? 0) + 0.5;
  }

  confirmQuickCollect(): void {
    const order = this.collectingOrder();
    if (!order || this.savingPayment() || !this.canConfirmQuickCollect()) return;

    const amount = this.effectiveCollectAmount();
    const method = this.collectMethod();

    let paymentDateIso: string | undefined;
    if (this.collectMode() === 'partial' && this.collectDate) {
      const [y, m, d] = this.collectDate.split('-').map(Number);
      if (y && m && d) {
        paymentDateIso = new Date(y, m - 1, d, 12, 0, 0).toISOString();
      }
    }

    const notes = this.collectNotes.trim() || undefined;
    this.savingPayment.set(true);

    this.api.addPayment(order.id, {
      amount,
      method,
      registeredBy: 'Admin',
      paymentDate: paymentDateIso,
      notes
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: savedPayment => {
          const { updatedOrder, fullyPaid } = applyQuickPaymentToOrder(order, savedPayment);

          if (fullyPaid) {
            this.unpaidOrders.update(list => list.filter(item => item.id !== order.id));
            this.toast.success(`${order.clientName} liquidó ${this.getFolio(order)} (${method})`);
          } else {
            this.unpaidOrders.update(list =>
              list.map(item => (item.id === order.id ? updatedOrder : item))
            );
            this.toast.success(
              `Abono registrado · Restan $${updatedOrder.balanceDue.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
            );
          }

          this.savingPayment.set(false);
          this.collectingOrder.set(null);
          // Actualiza KPIs de Reportes en segundo plano para que cuadre todo al instante
          this.loadReport(true);
        },
        error: err => {
          this.savingPayment.set(false);
          const msg = typeof err?.error === 'string'
            ? err.error
            : err?.error?.message || 'No se pudo registrar el cobro. Intenta de nuevo.';
          this.toast.error(msg);
        }
      });
  }

  // ── Recordatorios, enlace, cancelar y eliminar en Por Cobrar ──

  remindPayment(order: OrderSummaryDto): void {
    if ((order.balanceDue ?? 0) <= 0) return;
    const link = this.getPublicOrderLink(order);
    const message = buildPaymentReminderMessage(order.clientName, order.balanceDue ?? 0, link);
    this.shareRequest.set({
      title: 'Recordatorio de pago',
      recipientName: order.clientName,
      phone: order.clientPhone,
      message
    });
  }

  async sharePaymentReminder(channel: MessageShareChannel): Promise<void> {
    const request = this.shareRequest();
    if (!request) return;
    this.shareRequest.set(null);

    try {
      if (channel === 'whatsapp') {
        openWhatsAppShare(request.phone, request.message);
        this.toast.info('WhatsApp listo con el recordatorio');
        return;
      }

      if (channel === 'messenger') {
        const result = await shareMessageToMessenger(request.title, request.message);
        if (result === 'shared') {
          this.toast.success('Mensaje compartido desde las opciones del teléfono.');
        } else {
          this.toast.success('Texto copiado para pegar en Messenger');
        }
        return;
      }

      await copyMessageToClipboard(request.message);
      this.toast.success('Recordatorio copiado al portapapeles');
    } catch {
      this.toast.error('No se pudo preparar el mensaje.');
    }
  }

  async copyOrderLink(order: OrderSummaryDto): Promise<void> {
    try {
      await copyMessageToClipboard(this.getPublicOrderLink(order));
      this.toast.success(`Enlace de ${this.getFolio(order)} copiado`);
    } catch {
      this.toast.error('No se pudo copiar el enlace.');
    }
  }

  requestOrderAction(type: 'cancel' | 'delete', order: OrderSummaryDto): void {
    this.pendingOrderAction.set({ type, order });
  }

  closeOrderAction(): void {
    if (this.executingOrderAction()) return;
    this.pendingOrderAction.set(null);
  }

  executeOrderAction(): void {
    const action = this.pendingOrderAction();
    if (!action || this.executingOrderAction()) return;

    this.executingOrderAction.set(true);
    const request$ = action.type === 'delete'
      ? this.api.deleteOrder(action.order.id)
      : this.api.updateOrderStatus(action.order.id, { status: 'Canceled' });

    request$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.unpaidOrders.update(list => list.filter(o => o.id !== action.order.id));
          this.toast.success(
            action.type === 'delete'
              ? `Pedido ${this.getFolio(action.order)} eliminado`
              : `Pedido ${this.getFolio(action.order)} cancelado`
          );
          this.executingOrderAction.set(false);
          this.pendingOrderAction.set(null);
          this.loadReport(true);
        },
        error: err => {
          this.executingOrderAction.set(false);
          const msg = typeof err?.error === 'string'
            ? err.error
            : err?.error?.message || 'No se pudo completar la acción.';
          this.toast.error(msg);
        }
      });
  }

  // ── Meta del periodo ──

  startEditingGoal(): void {
    this.goalDraft = this.monthlyGoal() > 0 ? this.monthlyGoal() : '';
    this.editingGoal.set(true);
  }

  saveMonthlyGoal(): void {
    const clean = normalizeMonthlyGoalInput(this.goalDraft);
    this.monthlyGoal.set(clean);
    this.editingGoal.set(false);
    try {
      const key = this.getGoalStorageKey();
      if (clean > 0) localStorage.setItem(key, String(clean));
      else localStorage.removeItem(key);
    } catch {
      // Ignora si el almacenamiento está restringido en modo privado
    }
    if (clean > 0) {
      this.toast.success('Meta actualizada');
    }
  }

  private restoreMonthlyGoal(): void {
    try {
      const raw = localStorage.getItem(this.getGoalStorageKey());
      this.monthlyGoal.set(normalizeMonthlyGoalInput(raw));
    } catch {
      this.monthlyGoal.set(0);
    }
  }

  private getGoalStorageKey(): string {
    const businessId = this.auth.activeBusinessId() ?? 'default';
    return `nenis_reports_goal_${businessId}`;
  }

  // ── Exportación Excel autenticada (funciona en móvil, iOS y desktop) ──

  exportToExcel(): void {
    if (this.exportingExcel() || !this.startDate || !this.endDate) return;
    this.exportingExcel.set(true);

    this.api.exportOrdersExcel(this.startDate, this.endDate)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `Reporte_${this.startDate}_${this.endDate}.xlsx`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
          this.exportingExcel.set(false);
          this.toast.success('Excel descargado');
        },
        error: err => {
          this.exportingExcel.set(false);
          if (err?.status === 403) {
            this.toast.info('La exportación a Excel requiere un plan con la función de Exportar reportes.');
          } else {
            this.toast.error('No se pudo generar el archivo Excel.');
          }
        }
      });
  }

  // ── Gemini IA ──

  openGeminiModal(): void {
    if (!this.data()) return;
    this.showGeminiModal.set(true);
    if (!this.insights()) {
      this.askGemini();
    }
  }

  askGemini(): void {
    const report = this.data();
    if (!report || this.loadingInsights()) return;

    this.loadingInsights.set(true);
    this.api.getReportInsights(report)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: list => {
          this.insights.set(list ?? []);
          this.loadingInsights.set(false);
        },
        error: () => {
          this.loadingInsights.set(false);
          this.toast.error('No se pudo consultar a Gemini en este momento.');
        }
      });
  }

  // ── Helpers de presentación ──

  getFolio(order: OrderSummaryDto): string {
    return formatOrderFolio(order);
  }

  getStatusLabel(status: string): string {
    return formatOrderStatusLabel(status);
  }

  isDeliveredUnpaid(order: OrderSummaryDto): boolean {
    return isOrderDeliveredUnpaid(order);
  }

  formatMinutes(minutes: number): string {
    return formatMinutesLabel(minutes);
  }

  getInsightIcon(category: string): AppIconName {
    switch (category) {
      case 'Finanzas': return 'coins';
      case 'Ventas': return 'trending-up';
      case 'Clientas': return 'crown';
      case 'Riesgo': return 'alert-triangle';
      case 'Operación': return 'truck';
      default: return 'sparkles';
    }
  }

  getProductBarPct(revenue: number): number {
    const max = this.data()?.topProducts?.[0]?.revenue ?? 0;
    if (max <= 0) return 0;
    return Math.max(8, Math.round((revenue / max) * 100));
  }

  private getPublicOrderLink(order: OrderSummaryDto): string {
    return (order.link || '').replace('/o/', '/pedido/');
  }

  private isValidTab(value: string | null): value is ReportTabId {
    return value === 'resumen'
      || value === 'porCobrar'
      || value === 'financiero'
      || value === 'operativo'
      || value === 'clientes'
      || value === 'antiguos';
  }

  // ── Construcción de gráficas responsivas ──

  private buildCharts(r: ReportDto): void {
    const dates = r.ordersByDay.map(d => d.date.slice(5));
    const amounts = r.ordersByDay.map(d => d.amount);
    const counts = r.ordersByDay.map(d => d.count);

    const chartFont = 'Quicksand, system-ui, sans-serif';

    this.ordersTendencyOption = {
      textStyle: { fontFamily: chartFont },
      tooltip: { trigger: 'axis' },
      grid: { left: 8, right: 12, top: 18, bottom: 8, containLabel: true },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: '#fbcfe8' } },
        axisLabel: { color: '#9d174d', fontSize: 10 }
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#fdf2f8' } },
        axisLabel: { color: '#9d174d', fontSize: 10, formatter: '${value}' }
      },
      series: [{
        name: 'Ventas',
        type: 'line',
        smooth: true,
        symbolSize: 6,
        data: amounts,
        itemStyle: { color: '#ec4899' },
        lineStyle: { width: 3, color: '#ec4899' },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(236, 72, 153, 0.30)' },
              { offset: 1, color: 'rgba(236, 72, 153, 0.02)' }
            ]
          }
        }
      }]
    };

    this.paymentPieOption = {
      textStyle: { fontFamily: chartFont },
      tooltip: { trigger: 'item', formatter: '{b}: ${c} ({d}%)' },
      legend: { bottom: 0, textStyle: { color: '#831843', fontSize: 11 } },
      series: [{
        type: 'pie',
        radius: ['46%', '72%'],
        center: ['50%', '44%'],
        avoidLabelOverlap: true,
        itemStyle: { borderRadius: 8, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        data: [
          { value: r.cashAmount, name: 'Efectivo', itemStyle: { color: '#10b981' } },
          { value: r.transferAmount, name: 'Transferencia', itemStyle: { color: '#0ea5e9' } },
          { value: r.depositAmount, name: 'Otros', itemStyle: { color: '#8b5cf6' } }
        ]
      }]
    };

    this.billedVsCollectedOption = {
      textStyle: { fontFamily: chartFont },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 8, right: 12, top: 18, bottom: 8, containLabel: true },
      xAxis: {
        type: 'category',
        data: ['Vendido', 'Cobrado', 'Inversión', 'Rutas'],
        axisLabel: { color: '#831843', fontSize: 11, fontWeight: 'bold' }
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#fdf2f8' } },
        axisLabel: { color: '#9d174d', fontSize: 10, formatter: '${value}' }
      },
      series: [{
        type: 'bar',
        barMaxWidth: 44,
        data: [
          { value: r.totalRevenue, itemStyle: { color: '#ec4899', borderRadius: [10, 10, 0, 0] } },
          { value: r.totalCollected, itemStyle: { color: '#10b981', borderRadius: [10, 10, 0, 0] } },
          { value: r.totalInvestment, itemStyle: { color: '#f59e0b', borderRadius: [10, 10, 0, 0] } },
          { value: r.totalExpenses, itemStyle: { color: '#6366f1', borderRadius: [10, 10, 0, 0] } }
        ]
      }]
    };

    this.operationalLineOption = {
      textStyle: { fontFamily: chartFont },
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { color: '#831843', fontSize: 11 } },
      grid: { left: 8, right: 12, top: 18, bottom: 32, containLabel: true },
      xAxis: {
        type: 'category',
        data: dates,
        axisLabel: { color: '#9d174d', fontSize: 10 }
      },
      yAxis: [
        {
          type: 'value',
          name: 'Pedidos',
          splitLine: { lineStyle: { color: '#fdf2f8' } },
          axisLabel: { color: '#9d174d', fontSize: 10 }
        },
        {
          type: 'value',
          name: 'Venta',
          splitLine: { show: false },
          axisLabel: { color: '#6366f1', fontSize: 10, formatter: '${value}' }
        }
      ],
      series: [
        {
          name: 'Pedidos',
          type: 'bar',
          barMaxWidth: 26,
          data: counts,
          itemStyle: { color: '#f472b6', borderRadius: [8, 8, 0, 0] }
        },
        {
          name: 'Venta ($)',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          data: amounts,
          itemStyle: { color: '#6366f1' },
          lineStyle: { width: 2.5, color: '#6366f1' }
        }
      ]
    };

    const topReversed = [...r.topProducts].reverse();
    this.topProductsOption = {
      textStyle: { fontFamily: chartFont },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 8, right: 20, top: 10, bottom: 10, containLabel: true },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#fdf2f8' } },
        axisLabel: { color: '#9d174d', fontSize: 10, formatter: '${value}' }
      },
      yAxis: {
        type: 'category',
        data: topReversed.map(p => (p.name.length > 26 ? `${p.name.slice(0, 25)}…` : p.name)),
        axisLabel: { color: '#831843', fontSize: 11, fontWeight: 'bold' }
      },
      series: [{
        name: 'Ingreso',
        type: 'bar',
        barMaxWidth: 22,
        data: topReversed.map(p => p.revenue),
        itemStyle: { color: '#ec4899', borderRadius: [0, 8, 8, 0] }
      }]
    };

    this.supplierChartOption = {
      textStyle: { fontFamily: chartFont },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 8, right: 12, top: 18, bottom: 8, containLabel: true },
      xAxis: {
        type: 'category',
        data: r.supplierSummaries.map(s => (s.name.length > 14 ? `${s.name.slice(0, 13)}…` : s.name)),
        axisLabel: { color: '#831843', fontSize: 10 }
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#fdf2f8' } },
        axisLabel: { color: '#9d174d', fontSize: 10, formatter: '${value}' }
      },
      series: [{
        name: 'Invertido',
        type: 'bar',
        barMaxWidth: 40,
        data: r.supplierSummaries.map(s => s.totalInvested),
        itemStyle: { color: '#f59e0b', borderRadius: [10, 10, 0, 0] }
      }]
    };
  }
}
