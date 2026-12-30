import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, from, map, mergeMap, of, switchMap, toArray } from 'rxjs';
import { OrderSummaryDto } from '../../../core/models';
import { ApiService } from '../../../core/services/api.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { formatOrderFolio, formatOrderStatusLabel } from './reports.util';

type OldOrderStatusFilter = 'todos' | 'por-entregar' | 'entregados' | 'cancelados';

@Component({
  selector: 'app-old-orders-report',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-4 sm:space-y-5" aria-labelledby="old-orders-title">
      <header class="card-coquette flex flex-col gap-4 bg-white/80 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div class="flex items-start gap-3 min-w-0">
          <div class="icon-tile mt-0.5">
            <app-icon name="broom" [size]="20" />
          </div>
          <div class="min-w-0">
            <p class="page-eyebrow">Depuración de pedidos antiguos</p>
            <h2 id="old-orders-title" class="mt-0.5 text-xl font-black tracking-tight text-pink-950 sm:text-2xl">
              Pedidos con más de un mes
            </h2>
            <p class="mt-1.5 max-w-2xl text-xs font-medium leading-relaxed text-pink-700/80 sm:text-sm">
              Corte anterior al {{ cutoffDate() | date:'d MMM y':'UTC' }}.
              Puedes descargar respaldo CSV o seleccionar pedidos viejos para darlos de baja de forma segura.
            </p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button"
                  class="btn-coquette min-h-11 flex-1 border border-pink-200 bg-white px-4 text-xs font-bold text-pink-700 sm:flex-none sm:text-sm"
                  [disabled]="loading() || deleting()"
                  (click)="loadOrders()">
            <app-icon name="refresh" [size]="15" [class.animate-spin]="loading()" />
            <span>{{ loading() ? 'Cargando…' : 'Actualizar' }}</span>
          </button>
          <button type="button"
                  class="btn-coquette min-h-11 flex-1 bg-pink-500 px-4 text-xs font-black text-white shadow-sm active:scale-95 disabled:opacity-50 sm:flex-none sm:text-sm"
                  [disabled]="loading() || oldOrders().length === 0"
                  (click)="downloadCsv()">
            <app-icon name="download" [size]="15" />
            <span>Respaldo CSV</span>
          </button>
        </div>
      </header>

      <div class="rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs leading-relaxed text-amber-900 sm:p-4 sm:text-sm">
        <strong>Importante:</strong> Dar de baja elimina los pedidos seleccionados definitivamente.
        Los marcados como <em>“Sin artículos / $0”</em> suelen ser registros de apoyo o tandas — revísalos antes de borrar.
      </div>

      @if (loading()) {
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          @for (item of [1, 2, 3, 4]; track item) {
            <div class="shimmer h-24 rounded-2xl"></div>
          }
        </div>
        <div class="shimmer h-64 rounded-3xl"></div>
      } @else if (error()) {
        <div class="card-coquette border border-rose-200 bg-rose-50 p-6 text-center" role="alert">
          <p class="font-black text-rose-800">No se pudo cargar la lista</p>
          <p class="mt-1 text-sm text-rose-700">{{ error() }}</p>
          <button type="button"
                  class="btn-coquette mt-4 min-h-11 border border-rose-200 bg-white px-5 text-sm font-bold text-rose-700"
                  (click)="loadOrders()">
            Intentar de nuevo
          </button>
        </div>
      } @else {
        <!-- Resumen compacto -->
        <div class="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          <article class="card-coquette border border-pink-100 bg-white/85 p-3.5 sm:p-4">
            <p class="text-[10px] font-black uppercase tracking-wider text-pink-500">Pedidos antiguos</p>
            <p class="mt-1 text-xl font-black text-pink-950 sm:text-2xl">{{ oldOrders().length | number }}</p>
            <p class="mt-0.5 text-[11px] text-pink-500">Suma: {{ totalOldOrderValue() | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
          </article>
          <article class="card-coquette border border-orange-100 bg-orange-50/75 p-3.5 sm:p-4">
            <p class="text-[10px] font-black uppercase tracking-wider text-orange-600">Aún por entregar</p>
            <p class="mt-1 text-xl font-black text-orange-950 sm:text-2xl">{{ pendingDeliveryOrders().length | number }}</p>
            <p class="mt-0.5 text-[11px] text-orange-700">{{ pendingDeliveryTotal() | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
          </article>
          <article class="card-coquette border border-rose-100 bg-rose-50/75 p-3.5 sm:p-4">
            <p class="text-[10px] font-black uppercase tracking-wider text-rose-600">Saldo por cobrar</p>
            <p class="mt-1 text-xl font-black text-rose-950 sm:text-2xl">{{ balanceDueTotal() | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
            <p class="mt-0.5 text-[11px] text-rose-700">Pendiente en estos pedidos</p>
          </article>
          <article class="card-coquette border border-violet-100 bg-violet-50/75 p-3.5 sm:p-4">
            <p class="text-[10px] font-black uppercase tracking-wider text-violet-600">Revisar ($0 / vacíos)</p>
            <p class="mt-1 text-xl font-black text-violet-950 sm:text-2xl">{{ reviewOrders().length | number }}</p>
            <p class="mt-0.5 text-[11px] text-violet-700">Posibles registros de tanda</p>
          </article>
        </div>

        <!-- Filtros -->
        <section class="card-coquette space-y-3 bg-white/80 p-3.5 sm:p-5" aria-label="Filtros de pedidos antiguos">
          <div class="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <label class="block min-w-0">
              <span class="label-coquette mb-1 block text-[10px]">Buscar pedido o clienta</span>
              <input class="input-coquette min-h-11 w-full text-base"
                     type="search"
                     autocomplete="off"
                     placeholder="Nombre o #pedido…"
                     [ngModel]="searchTerm()"
                     (ngModelChange)="setSearchTerm($event)" />
            </label>
            <div>
              <span class="label-coquette mb-1 block text-[10px]">Estado</span>
              <div class="flex flex-wrap gap-1 rounded-2xl border border-pink-100 bg-pink-50/70 p-1">
                @for (filter of statusFilters; track filter.value) {
                  <button type="button"
                          class="min-h-10 rounded-xl px-3 text-xs font-bold transition-colors"
                          [class.bg-white]="statusFilter() === filter.value"
                          [class.text-pink-900]="statusFilter() === filter.value"
                          [class.shadow-sm]="statusFilter() === filter.value"
                          [class.text-pink-600]="statusFilter() !== filter.value"
                          (click)="setStatusFilter(filter.value)">
                    {{ filter.label }}
                  </button>
                }
              </div>
            </div>
          </div>

          <div class="flex flex-col gap-2.5 border-t border-pink-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p class="text-xs font-bold text-pink-800" aria-live="polite">
              Mostrando {{ filteredOrders().length | number }} de {{ oldOrders().length | number }} ·
              <span class="text-pink-600">{{ selectedOrders().length | number }} seleccionados</span>
            </p>
            <div class="flex flex-wrap gap-2">
              <button type="button"
                      class="btn-coquette min-h-11 flex-1 border border-pink-200 bg-white px-3 text-xs font-bold text-pink-700 sm:flex-none"
                      [disabled]="filteredPendingOrders().length === 0 || deleting()"
                      (click)="selectFilteredPendingOrders()">
                <app-icon name="check-square" [size]="14" />
                <span>Pendientes ({{ filteredPendingOrders().length }})</span>
              </button>
              <button type="button"
                      class="btn-coquette min-h-11 border border-pink-200 bg-white px-3 text-xs font-bold text-pink-700 disabled:opacity-40"
                      [disabled]="selectedOrders().length === 0 || deleting()"
                      (click)="clearSelection()">
                Limpiar
              </button>
              <button type="button"
                      class="btn-coquette min-h-11 flex-1 bg-rose-500 px-4 text-xs font-black text-white shadow-sm active:scale-95 disabled:opacity-40 sm:flex-none"
                      [disabled]="selectedOrders().length === 0 || deleting()"
                      (click)="requestDeleteSelected()">
                <app-icon name="trash" [size]="14" />
                <span>Dar de baja ({{ selectedOrders().length }})</span>
              </button>
            </div>
          </div>
        </section>

        @if (filteredOrders().length === 0) {
          <div class="card-coquette bg-white/75 px-5 py-12 text-center">
            <div class="icon-tile icon-tile-lg mx-auto mb-3">
              <app-icon name="flower" [size]="26" />
            </div>
            <h3 class="text-lg font-black text-pink-950">No hay pedidos antiguos aquí</h3>
            <p class="mt-1 text-xs text-pink-600 sm:text-sm">Tu historial está limpio o no coincide con el filtro actual.</p>
          </div>
        } @else {
          @if (pageCount() > 1) {
            <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-bold text-pink-700">
              <span>Página {{ currentPage() }} de {{ pageCount() }}</span>
              <div class="flex gap-2">
                <button type="button"
                        class="btn-coquette min-h-10 border border-pink-200 bg-white px-3.5 text-pink-700 disabled:opacity-40"
                        [disabled]="currentPage() <= 1"
                        (click)="previousPage()">
                  <app-icon name="arrow-left" [size]="14" />
                  <span>Anterior</span>
                </button>
                <button type="button"
                        class="btn-coquette min-h-10 border border-pink-200 bg-white px-3.5 text-pink-700 disabled:opacity-40"
                        [disabled]="currentPage() >= pageCount()"
                        (click)="nextPage()">
                  <span>Siguiente</span>
                  <app-icon name="arrow-right" [size]="14" />
                </button>
              </div>
            </div>
          }

          <div class="card-coquette overflow-hidden bg-white/85">
            <!-- Tabla Desktop -->
            <div class="hidden overflow-x-auto md:block">
              <table class="w-full min-w-[920px] text-left text-sm">
                <thead class="bg-pink-50/90 text-[10px] uppercase tracking-wider text-pink-700">
                  <tr>
                    <th class="px-3 py-3">Elegir</th>
                    <th class="px-3 py-3">Pedido</th>
                    <th class="px-3 py-3">Clienta</th>
                    <th class="px-3 py-3">Creado</th>
                    <th class="px-3 py-3">Antigüedad</th>
                    <th class="px-3 py-3">Estado</th>
                    <th class="px-3 py-3 text-right">Total</th>
                    <th class="px-3 py-3 text-right">Saldo</th>
                    <th class="px-3 py-3">Nota</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-pink-50">
                  @for (order of pagedOrders(); track order.id) {
                    <tr class="text-pink-950 hover:bg-pink-50/40">
                      <td class="px-3 py-3">
                        <input type="checkbox"
                               class="h-5 w-5 accent-pink-500"
                               [checked]="isSelected(order.id)"
                               [disabled]="deleting()"
                               [attr.aria-label]="'Seleccionar pedido ' + getFolio(order)"
                               (change)="toggleOrderSelection(order.id)" />
                      </td>
                      <td class="px-3 py-3 font-black">{{ getFolio(order) }}</td>
                      <td class="px-3 py-3 font-semibold">{{ order.clientName || 'Sin nombre' }}</td>
                      <td class="px-3 py-3 whitespace-nowrap">{{ order.createdAt | date:'d MMM y':'UTC' }}</td>
                      <td class="px-3 py-3 whitespace-nowrap font-bold">{{ getAgeDays(order) }} días</td>
                      <td class="px-3 py-3">
                        <span class="rounded-full bg-pink-100 px-2.5 py-1 text-[11px] font-bold text-pink-800">
                          {{ getStatusLabel(order.status) }}
                        </span>
                      </td>
                      <td class="px-3 py-3 text-right font-bold">{{ order.total | currency:'MXN':'symbol-narrow':'1.0-2' }}</td>
                      <td class="px-3 py-3 text-right" [class.font-black]="order.balanceDue > 0" [class.text-rose-600]="order.balanceDue > 0">
                        {{ order.balanceDue | currency:'MXN':'symbol-narrow':'1.0-2' }}
                      </td>
                      <td class="px-3 py-3">
                        <span [class]="getReviewReason(order) ? 'text-[11px] font-bold text-violet-700' : 'text-[11px] text-slate-400'">
                          {{ getReviewReason(order) || '—' }}
                        </span>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <!-- Cards Móvil -->
            <div class="space-y-2.5 p-3 md:hidden">
              @for (order of pagedOrders(); track order.id) {
                <article class="rounded-2xl border border-pink-100 bg-white p-3.5 shadow-sm"
                         [class.ring-2]="isSelected(order.id)"
                         [class.ring-pink-400]="isSelected(order.id)">
                  <div class="flex items-start justify-between gap-2.5">
                    <label class="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                      <input type="checkbox"
                             class="mt-0.5 h-5 w-5 shrink-0 accent-pink-500"
                             [checked]="isSelected(order.id)"
                             [disabled]="deleting()"
                             [attr.aria-label]="'Seleccionar pedido ' + getFolio(order)"
                             (change)="toggleOrderSelection(order.id)" />
                      <div class="min-w-0">
                        <p class="truncate text-sm font-black text-pink-950">
                          {{ order.clientName || 'Sin nombre' }}
                          <span class="text-pink-500">· {{ getFolio(order) }}</span>
                        </p>
                        <p class="mt-0.5 text-[11px] font-medium text-pink-600">
                          {{ order.createdAt | date:'d MMM y':'UTC' }} · hace {{ getAgeDays(order) }} días
                        </p>
                      </div>
                    </label>
                    <span class="shrink-0 rounded-full bg-pink-100 px-2.5 py-1 text-[10px] font-bold text-pink-800">
                      {{ getStatusLabel(order.status) }}
                    </span>
                  </div>

                  <div class="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-pink-50/60 px-2.5 py-2 text-center text-[11px]">
                    <div>
                      <span class="block text-[9px] font-bold uppercase text-pink-500">Total</span>
                      <strong class="text-pink-950">{{ order.total | currency:'MXN':'symbol-narrow':'1.0-0' }}</strong>
                    </div>
                    <div>
                      <span class="block text-[9px] font-bold uppercase text-pink-500">Pagado</span>
                      <strong class="text-emerald-700">{{ order.amountPaid | currency:'MXN':'symbol-narrow':'1.0-0' }}</strong>
                    </div>
                    <div>
                      <span class="block text-[9px] font-bold uppercase text-pink-500">Saldo</span>
                      <strong [class]="order.balanceDue > 0 ? 'text-rose-600' : 'text-pink-900'">
                        {{ order.balanceDue | currency:'MXN':'symbol-narrow':'1.0-0' }}
                      </strong>
                    </div>
                  </div>

                  @if (getReviewReason(order)) {
                    <p class="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-violet-50 px-3 py-1.5 text-[11px] font-bold text-violet-800">
                      <app-icon name="search" [size]="13" />
                      <span>{{ getReviewReason(order) }} · confirmar si es registro de tanda</span>
                    </p>
                  }
                </article>
              }
            </div>
          </div>
        }
      }
    </section>

    @if (showDeleteConfirmation()) {
      <div class="fixed inset-0 z-[5000] flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
           role="presentation"
           (click)="cancelDelete()">
        <section class="w-full max-w-lg rounded-t-3xl border border-rose-100 bg-[#fff8fb] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:p-6"
                 role="dialog"
                 aria-modal="true"
                 aria-labelledby="delete-old-orders-title"
                 (click)="$event.stopPropagation()">
          <p class="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-rose-500">
            <app-icon name="trash" [size]="14" />
            <span>Confirmar baja definitiva</span>
          </p>
          <h3 id="delete-old-orders-title" class="mt-1.5 text-xl font-black text-rose-950 sm:text-2xl">
            ¿Dar de baja {{ selectedOrders().length }} pedidos?
          </h3>
          <p class="mt-2 text-xs leading-relaxed text-rose-800 sm:text-sm">
            Esta acción elimina definitivamente los pedidos seleccionados y no se puede deshacer.
          </p>
          <ul class="mt-3 max-h-40 space-y-1 overflow-y-auto rounded-2xl bg-white p-3 text-xs text-pink-950 sm:text-sm">
            @for (order of selectedOrders().slice(0, 8); track order.id) {
              <li class="truncate">
                <strong>{{ getFolio(order) }}</strong> · {{ order.clientName || 'Sin nombre' }} ·
                {{ order.total | currency:'MXN':'symbol-narrow':'1.0-2' }}
              </li>
            }
            @if (selectedOrders().length > 8) {
              <li class="font-bold text-pink-500">Y {{ selectedOrders().length - 8 }} pedidos más…</li>
            }
          </ul>
          <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button"
                    class="btn-coquette min-h-11 border border-pink-200 bg-white px-5 text-sm font-bold text-pink-700 disabled:opacity-50"
                    [disabled]="deleting()"
                    (click)="cancelDelete()">
              Conservar pedidos
            </button>
            <button type="button"
                    class="btn-coquette min-h-11 bg-rose-500 px-5 text-sm font-black text-white shadow-sm disabled:opacity-50"
                    [disabled]="deleting()"
                    (click)="deleteSelectedOrders()">
              {{ deleting() ? 'Dando de baja…' : 'Sí, dar de baja' }}
            </button>
          </div>
        </section>
      </div>
    }
  `
})
export class OldOrdersReportComponent {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly pageSize = 100;
  private readonly displayPageSize = 50;
  private reportNow = new Date();

  readonly ordersChanged = output<void>();

  orders = signal<OrderSummaryDto[]>([]);
  loading = signal(false);
  error = signal('');
  searchTerm = signal('');
  statusFilter = signal<OldOrderStatusFilter>('todos');
  selectedOrderIds = signal<Set<number>>(new Set<number>());
  showDeleteConfirmation = signal(false);
  deleting = signal(false);
  currentPage = signal(1);
  cutoffDate = signal(this.subtractOneCalendarMonth(this.reportNow));

  readonly statusFilters: ReadonlyArray<{ value: OldOrderStatusFilter; label: string }> = [
    { value: 'todos', label: 'Todos' },
    { value: 'por-entregar', label: 'Por entregar' },
    { value: 'entregados', label: 'Entregados' },
    { value: 'cancelados', label: 'Cancelados' }
  ];

  oldOrders = computed(() => {
    const cutoffTime = this.cutoffDate().getTime();
    return this.orders()
      .filter(order => {
        const createdAt = Date.parse(order.createdAt);
        return Number.isFinite(createdAt) && createdAt < cutoffTime;
      })
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  });

  pendingDeliveryOrders = computed(() => this.oldOrders().filter(order => this.isPendingDelivery(order)));
  totalOldOrderValue = computed(() => this.oldOrders().reduce((sum, order) => sum + (order.total || 0), 0));
  pendingDeliveryTotal = computed(() => this.pendingDeliveryOrders().reduce((sum, order) => sum + (order.total || 0), 0));
  balanceDueTotal = computed(() => this.oldOrders().reduce((sum, order) => sum + Math.max(0, order.balanceDue || 0), 0));
  reviewOrders = computed(() => this.oldOrders().filter(order => this.getReviewReason(order) !== ''));

  filteredOrders = computed(() => {
    const search = this.searchTerm().trim().toLocaleLowerCase('es-MX');
    const filter = this.statusFilter();

    return this.oldOrders().filter(order => {
      if (search) {
        const idMatch = String(order.id).includes(search) || String(order.orderNumber || '').includes(search);
        const nameMatch = (order.clientName || '').toLocaleLowerCase('es-MX').includes(search);
        if (!idMatch && !nameMatch) return false;
      }
      if (filter === 'por-entregar' && !this.isPendingDelivery(order)) return false;
      if (filter === 'entregados' && !this.isDelivered(order)) return false;
      if (filter === 'cancelados' && !this.isCanceled(order)) return false;
      return true;
    });
  });

  selectedOrders = computed(() => this.oldOrders().filter(order => this.selectedOrderIds().has(order.id)));
  filteredPendingOrders = computed(() => this.filteredOrders().filter(order => this.isPendingDelivery(order)));
  pageCount = computed(() => Math.max(1, Math.ceil(this.filteredOrders().length / this.displayPageSize)));
  pagedOrders = computed(() => {
    const start = (this.currentPage() - 1) * this.displayPageSize;
    return this.filteredOrders().slice(start, start + this.displayPageSize);
  });

  constructor() {
    this.loadOrders();
  }

  loadOrders(): void {
    if (this.loading() || this.deleting()) return;
    this.loading.set(true);
    this.error.set('');
    this.selectedOrderIds.set(new Set<number>());
    this.currentPage.set(1);
    this.reportNow = new Date();
    const cutoff = this.subtractOneCalendarMonth(this.reportNow);
    this.cutoffDate.set(cutoff);

    const queryEnd = new Date(cutoff);
    queryEnd.setUTCDate(queryEnd.getUTCDate() + 1);
    const dateTo = queryEnd.toISOString().slice(0, 10);

    this.api.getOrdersPaged(1, this.pageSize, undefined, undefined, undefined, undefined, dateTo).pipe(
      switchMap(firstPage => {
        const effectivePageSize = firstPage.pageSize || this.pageSize;
        const totalPages = Math.ceil(firstPage.totalCount / effectivePageSize);
        const additionalPages = Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) => index + 2);

        if (additionalPages.length === 0) return of(firstPage.items);

        return from(additionalPages).pipe(
          mergeMap(page => this.api.getOrdersPaged(page, effectivePageSize, undefined, undefined, undefined, undefined, dateTo), 4),
          toArray(),
          map(pages => [...firstPage.items, ...pages.flatMap(page => page.items)])
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: orders => {
        this.orders.set(orders);
        this.loading.set(false);
      },
      error: () => {
        this.orders.set([]);
        this.error.set('No se pudo conectar con el servidor. Intenta de nuevo.');
        this.loading.set(false);
      }
    });
  }

  getFolio(order: OrderSummaryDto): string {
    return formatOrderFolio(order);
  }

  getAgeDays(order: OrderSummaryDto): number {
    return Math.max(0, Math.floor((this.reportNow.getTime() - Date.parse(order.createdAt)) / 86_400_000));
  }

  getStatusLabel(status: string): string {
    return formatOrderStatusLabel(status);
  }

  getReviewReason(order: OrderSummaryDto): string {
    const noItems = (order.itemsCount || 0) === 0;
    const noTotal = (order.total || 0) <= 0;
    if (noItems && noTotal) return 'Sin artículos y $0';
    if (noItems) return 'Sin artículos';
    if (noTotal) return 'Total $0';
    return '';
  }

  isSelected(orderId: number): boolean {
    return this.selectedOrderIds().has(orderId);
  }

  toggleOrderSelection(orderId: number): void {
    if (this.deleting()) return;
    const next = new Set(this.selectedOrderIds());
    if (next.has(orderId)) next.delete(orderId);
    else next.add(orderId);
    this.selectedOrderIds.set(next);
  }

  selectFilteredPendingOrders(): void {
    if (this.deleting()) return;
    const next = new Set(this.selectedOrderIds());
    for (const order of this.filteredPendingOrders()) next.add(order.id);
    this.selectedOrderIds.set(next);
  }

  setSearchTerm(value: string): void {
    this.searchTerm.set(value);
    this.currentPage.set(1);
  }

  setStatusFilter(filter: OldOrderStatusFilter): void {
    this.statusFilter.set(filter);
    this.currentPage.set(1);
  }

  previousPage(): void {
    this.currentPage.update(page => Math.max(1, page - 1));
  }

  nextPage(): void {
    this.currentPage.update(page => Math.min(this.pageCount(), page + 1));
  }

  clearSelection(): void {
    if (!this.deleting()) this.selectedOrderIds.set(new Set<number>());
  }

  requestDeleteSelected(): void {
    if (this.selectedOrders().length > 0 && !this.deleting()) {
      this.showDeleteConfirmation.set(true);
    }
  }

  cancelDelete(): void {
    if (!this.deleting()) this.showDeleteConfirmation.set(false);
  }

  deleteSelectedOrders(): void {
    if (this.deleting()) return;
    const orderIds = this.selectedOrders().map(order => order.id);
    if (orderIds.length === 0) {
      this.showDeleteConfirmation.set(false);
      return;
    }

    this.deleting.set(true);
    from(orderIds).pipe(
      mergeMap(orderId => this.api.deleteOrder(orderId).pipe(
        map(() => ({ orderId, succeeded: true })),
        catchError(() => of({ orderId, succeeded: false }))
      ), 4),
      toArray(),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: results => {
        const deletedIds = new Set(results.filter(r => r.succeeded).map(r => r.orderId));
        const failedIds = results.filter(r => !r.succeeded).map(r => r.orderId);
        this.orders.update(list => list.filter(o => !deletedIds.has(o.id)));
        this.selectedOrderIds.update(ids => new Set([...ids].filter(id => !deletedIds.has(id))));
        this.currentPage.update(page => Math.min(page, this.pageCount()));

        if (failedIds.length === 0) {
          this.toast.success(`Se dieron de baja ${deletedIds.size} pedidos`);
        } else {
          this.toast.error(`Se eliminaron ${deletedIds.size}, pero ${failedIds.length} no se pudieron borrar (ej. están en bolsa compartida).`);
        }

        if (deletedIds.size > 0) {
          this.ordersChanged.emit();
        }
        this.showDeleteConfirmation.set(false);
        this.deleting.set(false);
      },
      error: () => {
        this.toast.error('Ocurrió un error al dar de baja los pedidos.');
        this.showDeleteConfirmation.set(false);
        this.deleting.set(false);
      }
    });
  }

  downloadCsv(): void {
    const headers = ['Pedido', 'Clienta', 'Fecha creación UTC', 'Antigüedad (días)', 'Estado', 'Tipo', 'Artículos', 'Total', 'Pagado', 'Saldo', 'Revisión'];
    const rows = this.oldOrders().map(order => [
      this.getFolio(order),
      order.clientName || '',
      new Date(order.createdAt).toISOString(),
      this.getAgeDays(order),
      this.getStatusLabel(order.status),
      order.orderType || order.type || '',
      order.itemsCount || 0,
      order.total || 0,
      order.amountPaid || 0,
      order.balanceDue || 0,
      this.getReviewReason(order)
    ]);
    const csv = [headers, ...rows]
      .map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pedidos-antiguos-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.toast.success('Respaldo CSV descargado');
  }

  private isPendingDelivery(order: OrderSummaryDto): boolean {
    return !this.isDelivered(order) && !this.isCanceled(order);
  }

  private isDelivered(order: OrderSummaryDto): boolean {
    return (order.status || '').toLocaleLowerCase() === 'delivered';
  }

  private isCanceled(order: OrderSummaryDto): boolean {
    const status = (order.status || '').toLocaleLowerCase();
    return status === 'canceled' || status === 'cancelled';
  }

  private subtractOneCalendarMonth(date: Date): Date {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() - 1;
    const targetYear = month < 0 ? year - 1 : year;
    const targetMonth = (month + 12) % 12;
    const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    const day = Math.min(date.getUTCDate(), lastDayOfTargetMonth);

    return new Date(Date.UTC(
      targetYear,
      targetMonth,
      day,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds()
    ));
  }
}
