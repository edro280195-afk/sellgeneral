import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Capacitor } from '@capacitor/core';
import { Printer } from '@capgo/capacitor-printer';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { PushNotificationService } from '../../../core/services/push-notification.service';
import {
  LoyaltyRewardDto,
  ORDER_STATUS_CSS,
  ORDER_STATUS_LABELS,
  OrderPackageDto,
  OrderPaymentDto,
  OrderPaymentReportDto,
  OrderReminderDto,
  OrderStatsDto,
  OrderStatus,
  OrderSummaryDto
} from '../../../core/models';
import { gsap } from 'gsap';
import { BirthdayCouponComponent } from '../../../shared/components/birthday-coupon/birthday-coupon.component';
import { LabelEditorComponent, LabelPrintRequest } from '../../../shared/components/label-editor/label-editor.component';
import { UniversalPrintModalComponent } from '../../../shared/components/universal-print-modal/universal-print-modal.component';
import { CouponService } from '../../../core/services/coupon.service';
import { NenisLabelPrinterService } from '../../../core/services/nenis-label-printer.service';
import { SignalRService } from '../../../core/services/signalr.service';
import { ThemeService } from '../../../core/services/theme.service';
import { GoogleAutocompleteDirective } from '../../../shared/directives/google-autocomplete.directive';
import { buildOrderMessage, buildPaymentReminderMessage } from '../../../core/utils/order-message.util';
import {
  copyMessageToClipboard,
  MessageShareChannel,
  MessageShareRequest,
  openWhatsAppShare,
  shareMessageToMessenger
} from '../../../core/utils/message-sharing.util';
import { MessageShareDialogComponent } from '../../../shared/components/message-share-dialog/message-share-dialog.component';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { bagLabel, missingPackageCount } from './order-bags.util';
import {
  buildReminderRequest,
  draftFromReminder,
  draftPreview,
  emptyDraft,
  REMINDER_LEAD_OPTIONS,
  ReminderDraft,
  ReminderState,
  reminderState,
  reminderSummary
} from './order-reminder.util';

type OrderDrawerTab = 'summary' | 'items' | 'delivery' | 'payment' | 'merge';

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [
    FormsModule,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    RouterLink,
    BirthdayCouponComponent,
    LabelEditorComponent,
    UniversalPrintModalComponent,
    GoogleAutocompleteDirective,
    MessageShareDialogComponent,
    AppIconComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './orders.component.css',
  template: `
    <div class="rb-orders-shell space-y-4 sm:space-y-5">
      <!-- Header -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between animate-slide-down">
        <div class="page-title-group">
          <span class="icon-tile" aria-hidden="true">
            <app-icon name="package" [size]="22" />
          </span>
          <div class="rb-orders-heading">
            <p class="page-eyebrow">{{ theme.name() || auth.displayName() || 'Tu tienda' }}</p>
            <h1>Pedidos</h1>
          </div>
        </div>
        <div class="rb-orders-header-actions grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <button type="button"
                  class="btn-coquette btn-outline-pink flex items-center justify-center gap-1.5 px-3 text-xs font-black"
                  (click)="openExchangeRateModal()"
                  title="Tipo de cambio del día para cobros en dólares">
            <app-icon name="banknote" [size]="15" />
            <span>TC:</span>
            <strong>\${{ dailyExchangeRate() }}</strong>
          </button>
          <label class="btn-coquette btn-outline-pink flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap px-3 text-xs sm:text-sm">
            <app-icon name="upload" [size]="15" />
            Excel
            <input type="file" accept=".xlsx,.xls" class="hidden" (change)="uploadExcel($event)" />
          </label>
          <a routerLink="/admin/orders/cash-sales"
             class="btn-coquette btn-outline-pink flex items-center justify-center gap-1.5 whitespace-nowrap px-3 text-xs sm:text-sm">
            <app-icon name="banknote" [size]="15" />
            Venta Contado
          </a>
          <a routerLink="/admin/send-links"
             class="btn-coquette btn-outline-pink flex items-center justify-center gap-1.5 whitespace-nowrap px-3 text-xs sm:text-sm">
            <app-icon name="mail" [size]="15" />
            Enlaces
          </a>
          <a routerLink="/admin/order-consolidations"
             class="btn-coquette btn-outline-pink flex items-center justify-center gap-1.5 whitespace-nowrap px-3 text-xs sm:text-sm">
            <app-icon name="shopping-bag" [size]="15" />
            Bolsas
          </a>
          <a routerLink="/admin/capture"
             class="btn-coquette btn-pink col-span-2 flex items-center justify-center gap-1.5 whitespace-nowrap px-4 text-xs sm:col-span-1 sm:text-sm">
            <app-icon name="sparkles" [size]="15" />
            Nuevo Pedido
          </a>
        </div>
      </div>

      <!-- KPIs de Resumen -->
      <section class="rb-orders-summary" aria-label="Resumen de pedidos">
        <button type="button" class="rb-orders-summary-card rb-orders-summary-card-primary" (click)="setStatusFilter('')">
          <span>Total</span>
          <strong>{{ getOrderTotal() | number:'1.0-0' }}</strong>
          <small>Pedidos registrados</small>
        </button>
        <button type="button" class="rb-orders-summary-card" (click)="setStatusFilter('Pending')">
          <span>Pendientes</span>
          <strong>{{ getPendingCount() | number:'1.0-0' }}</strong>
          <small>Por confirmar</small>
        </button>
        <button type="button" class="rb-orders-summary-card" (click)="setStatusFilter('InRoute')">
          <span>En ruta</span>
          <strong>{{ getInRouteCount() | number:'1.0-0' }}</strong>
          <small>En camino</small>
        </button>
        <div class="rb-orders-summary-card">
          <span>Por cobrar</span>
          <strong>{{ getPendingAmount() | currency:'MXN':'symbol-narrow':'1.0-0' }}</strong>
          <small>Saldo activo</small>
        </div>
        <button type="button"
                class="rb-orders-summary-card transition-transform hover:scale-[1.02]"
                [class.border-rose-300]="getUnpaidDeliveredCount() > 0"
                [class.bg-rose-50]="getUnpaidDeliveredCount() > 0"
                (click)="setStatusFilter('unpaid_delivered')">
          <span class="!inline-flex items-center gap-1 text-rose-700"><app-icon name="alert-triangle" [size]="13" /> Sin pago</span>
          <strong class="text-rose-600">{{ getUnpaidDeliveredCount() | number:'1.0-0' }}</strong>
          <small class="text-rose-600">Entregados sin cobrar</small>
        </button>
        <button type="button"
                class="rb-orders-summary-card transition-transform hover:scale-[1.02]"
                [class.border-amber-300]="pendingPaymentReports().length > 0"
                [class.bg-amber-50]="pendingPaymentReports().length > 0"
                (click)="showPendingReportsPanel.set(!showPendingReportsPanel())">
          <span class="!inline-flex items-center gap-1 text-amber-800"><app-icon name="bell" [size]="13" /> Por confirmar</span>
          <strong class="text-amber-700">{{ pendingPaymentReports().length | number:'1.0-0' }}</strong>
          <small class="text-amber-700">Pagos reportados</small>
        </button>
      </section>

      <!-- Bandeja de Pagos Reportados por Confirmar -->
      @if (pendingPaymentReports().length > 0 && showPendingReportsPanel()) {
        <section class="rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-pink-50/70 to-white p-4 shadow-md space-y-3 animate-fade-in">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-amber-700">
                <app-icon name="bell" [size]="12" />
                Revisión de pagos
              </p>
              <h2 class="text-sm font-black text-pink-900">Pagos reportados esperando tu confirmación ({{ pendingPaymentReports().length }})</h2>
            </div>
            <button type="button" class="text-xs font-bold text-amber-800 hover:text-amber-950 px-2 py-1" (click)="showPendingReportsPanel.set(false)">Ocultar</button>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            @for (rep of pendingPaymentReports(); track rep.id) {
              <div class="bg-white/95 rounded-2xl p-3.5 border border-amber-200 shadow-sm space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-xs font-black text-pink-900 truncate">{{ rep.clientName || 'Clienta' }} · Pedido #{{ rep.orderId }}</p>
                    <p class="text-[11px] font-bold text-amber-800">
                      {{ rep.method }}
                      @if (rep.reference) { · <span class="font-mono">{{ rep.reference }}</span> }
                    </p>
                    <p class="text-[10px] text-pink-600">{{ rep.createdAt | date:'dd MMM, h:mm a' }}</p>
                  </div>
                  <span class="text-base font-black text-emerald-700 shrink-0">{{ rep.amount | currency:'MXN':'symbol-narrow' }}</span>
                </div>
                @if (rep.notes) {
                  <p class="text-[11px] text-pink-800 bg-pink-50/70 rounded-xl px-2.5 py-1.5">{{ rep.notes }}</p>
                }
                @if (rep.proofImageUrl) {
                  <a [href]="rep.proofImageUrl" target="_blank" rel="noopener noreferrer"
                     class="inline-flex items-center gap-1.5 text-[11px] font-black text-violet-700 bg-violet-50 border border-violet-200 px-2.5 py-1 rounded-xl hover:bg-violet-100">
                    <app-icon name="camera" [size]="13" />
                    Ver comprobante
                  </a>
                }
                <div class="grid grid-cols-2 gap-2 pt-1">
                  <button type="button" [disabled]="reviewingReportId() === rep.id"
                          class="btn-coquette py-2 px-3 text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm disabled:opacity-50"
                          (click)="confirmPaymentReport(rep)">
                    @if (reviewingReportId() === rep.id) {
                      <app-icon name="hourglass" [size]="14" /> Procesando...
                    } @else {
                      <app-icon name="check-circle" [size]="14" /> Confirmar recibido
                    }
                  </button>
                  <button type="button" [disabled]="reviewingReportId() === rep.id"
                          class="btn-coquette py-2 px-3 text-xs font-black bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 disabled:opacity-50"
                          (click)="rejectPaymentReport(rep)">
                    <app-icon name="x-circle" [size]="14" />
                    Rechazar
                  </button>
                </div>
              </div>
            }
          </div>
        </section>
      }

      <!-- Filters -->
      <div class="rb-orders-filters card-coquette p-3 sm:p-4 animate-slide-up delay-100">
        <div class="flex flex-wrap gap-3 items-end">
          <div class="flex-1 min-w-[200px]">
            <div class="mb-1 flex items-center justify-between gap-2">
              <label class="label-coquette mb-0 inline-flex items-center gap-1.5" for="orders-search">
                <app-icon name="search" [size]="13" />
                Buscar
              </label>
              <button class="btn-coquette btn-ghost flex min-h-10 shrink-0 items-center justify-center px-3 text-xs sm:hidden"
                      type="button"
                      [attr.aria-expanded]="filtersOpen()"
                      aria-controls="orders-advanced-filters"
                      (click)="toggleFilters()">
                {{ filtersOpen() ? 'Ocultar filtros' : 'Más filtros' }}
              </button>
            </div>
            <input id="orders-search" class="input-coquette" placeholder="Clienta, artículo o #123..." [(ngModel)]="search" (input)="onSearchInput()" />
          </div>
          <div id="orders-advanced-filters" class="orders-advanced-filters" [class.is-open]="filtersOpen()">
            <div class="w-[calc(50%-0.375rem)] min-w-0 sm:w-auto">
              <label class="label-coquette inline-flex items-center gap-1.5" for="orders-status">
                <app-icon name="clipboard" [size]="13" />
                Estado
              </label>
              <select id="orders-status" class="input-coquette w-full" [(ngModel)]="statusFilter" (change)="onFilterChange()">
                <option value="">Todos</option>
                <option value="unpaid_delivered">Entregado sin pago</option>
                <option value="Pending">Pendiente</option>
                <option value="Confirmed">Confirmado</option>
                <option value="InRoute">En Ruta</option>
                <option value="Delivered">Entregado</option>
                <option value="NotDelivered">No Entregado</option>
                <option value="Canceled">Cancelado</option>
                <option value="Postponed">Pospuesto</option>
              </select>
            </div>
            <div class="w-[calc(50%-0.375rem)] min-w-0 sm:w-auto">
              <label class="label-coquette inline-flex items-center gap-1.5" for="orders-type">
                <app-icon name="truck" [size]="13" />
                Tipo
              </label>
              <select id="orders-type" class="input-coquette w-full" [(ngModel)]="orderTypeFilter" (change)="onFilterChange()">
                <option value="">Todos</option>
                <option value="Delivery">Domicilio</option>
                <option value="PickUp">Recoger</option>
              </select>
            </div>
            <div class="w-[calc(50%-0.375rem)] min-w-0 sm:w-auto">
              <label class="label-coquette inline-flex items-center gap-1.5" for="orders-client-type">
                <app-icon name="tag" [size]="13" />
                Clienta
              </label>
              <select id="orders-client-type" class="input-coquette w-full" [(ngModel)]="typeFilter" (change)="onFilterChange()">
                <option value="">Todas</option>
                <option value="Nueva">Nueva</option>
                <option value="Frecuente">Frecuente</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Chips de estado rápidos -->
        <div class="rb-orders-filter-chips" aria-label="Filtros de estado rápidos">
          <button type="button" class="rb-orders-chip" [class.is-active]="!statusFilter" (click)="setStatusFilter('')">
            Todos <strong>{{ getOrderTotal() | number:'1.0-0' }}</strong>
          </button>
          <button type="button" class="rb-orders-chip" [class.is-active]="statusFilter === 'Pending'" (click)="setStatusFilter('Pending')">
            Pendientes <strong>{{ getPendingCount() | number:'1.0-0' }}</strong>
          </button>
          <button type="button" class="rb-orders-chip" [class.is-active]="statusFilter === 'Confirmed'" (click)="setStatusFilter('Confirmed')">
            Confirmados
          </button>
          <button type="button" class="rb-orders-chip" [class.is-active]="statusFilter === 'InRoute'" (click)="setStatusFilter('InRoute')">
            En ruta <strong>{{ getInRouteCount() }}</strong>
          </button>
          <button type="button" class="rb-orders-chip" [class.is-active]="statusFilter === 'Delivered'" (click)="setStatusFilter('Delivered')">
            Entregados
          </button>
          <button type="button" class="rb-orders-chip"
                  [class.is-active]="statusFilter === 'unpaid_delivered'"
                  [class.border-rose-400]="getUnpaidDeliveredCount() > 0"
                  (click)="setStatusFilter('unpaid_delivered')">
            <app-icon name="alert-triangle" [size]="13" class="text-rose-600" />
            Sin pago <strong>{{ getUnpaidDeliveredCount() }}</strong>
          </button>
        </div>
      </div>

      <!-- Order Stats Bar -->
      @if (totalCount() > 0) {
        <div class="text-xs sm:text-sm text-pink-700 font-semibold animate-fade-in">
          Mostrando {{ orders().length }} de {{ totalCount() }} pedidos
        </div>
      }

      <!-- Orders List -->
      @if (loading()) {
        <div class="space-y-3">
          @for (i of [1,2,3]; track i) {
            <div class="shimmer h-28 rounded-2xl"></div>
          }
        </div>
      } @else {
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 pb-8">
          @for (order of orders(); track order.id) {
            <article [attr.id]="'order-card-' + order.id"
                     [class.rb-focus-pulse]="highlightOrderId() === order.id"
                     class="order-card-anim group relative rounded-[1.75rem] p-[1px] bg-gradient-to-br from-pink-200/70 via-white to-rose-200/70 hover:from-pink-300/90 hover:to-rose-300/90 transition-all duration-300">
              <div class="relative bg-white/95 backdrop-blur-xl rounded-[1.7rem] p-4 sm:p-5 flex flex-col h-full shadow-[0_8px_28px_rgba(244,114,182,0.08)]">

                <!-- Card Header -->
                <div class="flex justify-between items-start gap-2 mb-3">
                  <div class="flex flex-col gap-1.5 min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="text-xs font-black text-pink-700 tracking-wider uppercase">Pedido #{{ order.orderNumber || order.id }}</span>
                      @if (order.isOpenDate || (order.tags && order.tags.includes('ContadoTanda'))) {
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-pink-100 text-pink-800 border border-pink-200">
                          <app-icon name="banknote" [size]="11" />
                          Contado Tanda
                        </span>
                      }
                    </div>
                    <span class="inline-flex items-center gap-1.5 w-fit px-2.5 py-0.5 rounded-xl text-[11px] font-bold bg-pink-50 text-pink-800 border border-pink-100">
                      <app-icon [name]="order.orderType === 'Delivery' ? 'truck' : 'store'" [size]="12" />
                      {{ order.orderType === 'Delivery' ? 'Domicilio' : 'Recoger' }}
                    </span>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    @if (canHaveReminder(order)) {
                      <button type="button"
                              class="w-9 h-9 rounded-full border text-amber-700 flex items-center justify-center transition-all active:scale-90"
                              [class]="reminderBellClass(order)"
                              [attr.aria-label]="reminderBellTitle(order)"
                              [attr.aria-pressed]="reminderEditFor() === order.id"
                              [title]="reminderBellTitle(order)"
                              (click)="toggleReminderEditor(order)">
                        <app-icon name="bell" [size]="16" />
                      </button>
                    }
                    <span class="badge shadow-sm status-badge" [class]="getStatusClass(order.status)" [attr.data-id]="order.id">
                      {{ getStatusLabel(order.status) }}
                    </span>
                    <button type="button"
                            class="w-9 h-9 rounded-full bg-white text-rose-700 border border-pink-100 hover:bg-rose-50 flex items-center justify-center shadow-sm"
                            aria-label="Eliminar pedido"
                            title="Eliminar pedido"
                            (click)="deleteOrder(order.id)">
                      <app-icon name="trash" [size]="15" />
                    </button>
                  </div>
                </div>

                <!-- Main Info -->
                <div class="flex-1 mb-4 space-y-1.5">
                  <div class="flex items-center gap-2 flex-wrap">
                    <p class="text-base sm:text-lg font-black text-pink-900 leading-tight">{{ order.clientName }}</p>
                    <span class="px-2 py-0.5 text-[10px] rounded-full font-black uppercase border"
                          [class]="order.type === 'Frecuente' ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-sky-50 text-sky-700 border-sky-200'">
                      {{ order.type === 'Frecuente' ? 'Frecuente' : 'Nueva' }}
                    </span>
                  </div>

                  @if (order.mergedIntoOrderId) {
                    <p class="text-xs font-bold text-violet-700 inline-flex items-center gap-1">
                      <app-icon name="arrow-up-right" [size]="13" />
                      Fusionado en pedido #{{ order.mergedIntoOrderNumber ?? order.mergedIntoOrderId }}
                    </p>
                  }

                  @if (order.clientAddress) {
                    <p class="text-xs text-pink-700 flex items-start gap-1.5">
                      <app-icon name="map-pin" [size]="13" class="mt-0.5 shrink-0 text-pink-500" />
                      <span class="line-clamp-2">{{ order.clientAddress }}</span>
                    </p>
                  }

                  <p class="text-[11px] text-pink-600 font-medium flex items-center gap-1.5">
                    <app-icon name="calendar" [size]="12" />
                    {{ order.createdAt | date:'dd MMM yyyy, h:mm a' }}
                  </p>

                  @if (order.scheduledDeliveryDate) {
                    <p class="text-[11px] text-pink-700 font-black flex items-center gap-1.5">
                      <app-icon name="truck" [size]="12" />
                      Entrega: {{ order.scheduledDeliveryDate | date:'dd MMM yyyy' }}
                      @if (hasScheduledTime(order.scheduledDeliveryDate)) { · {{ order.scheduledDeliveryDate | date:'h:mm a' }} }
                    </p>
                  } @else if (order.isOpenDate) {
                    <p class="text-[11px] text-amber-700 font-black flex items-center gap-1.5">
                      <app-icon name="calendar" [size]="12" />
                      Entrega: Fecha abierta
                    </p>
                  }

                  @if (order.deliveryTime) {
                    <p class="text-[11px] text-purple-700 font-bold flex items-center gap-1.5">
                      <app-icon name="clock" [size]="12" />
                      {{ order.deliveryTime }}
                    </p>
                  }

                  <!-- Campanita: recordatorio privado -->
                  @if (reminderEditFor() === order.id) {
                    <div class="mt-2 bg-amber-50/90 rounded-2xl p-3 border border-amber-200 space-y-2.5" [attr.id]="'rem-editor-' + order.id">
                      <p class="text-[10px] font-black text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                        <app-icon name="bell" [size]="12" />
                        Campanita · recordatorio privado
                      </p>
                      <div class="grid grid-cols-2 gap-2">
                        <div>
                          <label class="block text-[10px] font-bold text-pink-900 mb-1" [attr.for]="'rem-date-' + order.id">Día</label>
                          <input [id]="'rem-date-' + order.id" type="date" class="input-coquette py-1.5 text-xs w-full" [(ngModel)]="reminderDraft.date" />
                        </div>
                        <div>
                          <label class="block text-[10px] font-bold text-pink-900 mb-1" [attr.for]="'rem-time-' + order.id">Hora acordada</label>
                          <input [id]="'rem-time-' + order.id" type="time" class="input-coquette py-1.5 text-xs w-full" [(ngModel)]="reminderDraft.time" />
                        </div>
                      </div>
                      <div class="flex flex-wrap gap-1.5">
                        @for (opt of reminderLeadOptions; track opt.value) {
                          <button type="button"
                                  class="px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all"
                                  [class]="reminderDraft.leadMinutes === opt.value ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-amber-800 border-amber-200'"
                                  (click)="reminderDraft.leadMinutes = opt.value">{{ opt.label }}</button>
                        }
                      </div>
                      <textarea rows="2" maxlength="500" class="input-coquette text-xs py-1.5 w-full"
                                placeholder="Nota (ej. entregar en su trabajo)"
                                [(ngModel)]="reminderDraft.note"></textarea>
                      @if (reminderPreview()) {
                        <p class="text-[10px] font-bold text-amber-800 flex items-center gap-1">
                          <app-icon name="clock" [size]="12" />
                          {{ reminderPreview() }}
                        </p>
                      }
                      <div class="flex flex-wrap gap-1.5">
                        <button type="button" class="btn-coquette btn-pink flex-1 py-2 text-xs font-black" [disabled]="savingReminder()" (click)="saveReminder(order)">
                          {{ savingReminder() ? 'Guardando…' : 'Guardar' }}
                        </button>
                        @if (reminderFor(order)) {
                          <button type="button" class="btn-coquette btn-outline-pink px-3 py-2 text-xs" [disabled]="savingReminder()" (click)="removeReminder(order)">Quitar</button>
                        }
                        <button type="button" class="px-2.5 py-2 text-xs font-bold text-pink-700" [disabled]="savingReminder()" (click)="reminderEditFor.set(null)">Cerrar</button>
                      </div>
                    </div>
                  } @else if (reminderFor(order); as rem) {
                    <button type="button"
                            class="mt-2 w-full text-left rounded-xl px-3 py-2 border transition-all"
                            [class]="reminderPillClass(rem)"
                            (click)="openReminderEditor(order)">
                      <span class="flex items-center gap-1.5 text-[11px] font-black">
                        <app-icon [name]="reminderStateOf(rem) === 'sent' ? 'check-circle' : reminderStateOf(rem) === 'due' ? 'clock' : 'bell'" [size]="13" />
                        {{ reminderStateOf(rem) === 'sent' ? 'Ya sonó' : reminderStateOf(rem) === 'due' ? 'Toca avisar' : 'Campanita' }}
                        · {{ reminderSummaryText(rem) }}
                      </span>
                      @if (rem.note) {
                        <span class="flex items-start gap-1 text-[10px] font-medium mt-0.5 break-words">
                          <app-icon name="file-text" [size]="11" class="mt-0.5 shrink-0" />
                          {{ rem.note }}
                        </span>
                      }
                    </button>
                  }

                  <!-- Bolsas rápidas con QR -->
                  <div class="pt-1">
                    @if (bagsEditFor() === order.id) {
                      <div class="bg-pink-50 rounded-xl p-2 border border-pink-200 flex flex-wrap gap-1.5 items-center">
                        <span class="text-[10px] font-black text-pink-700 uppercase w-full flex items-center gap-1">
                          <app-icon name="shopping-bag" [size]="12" />
                          Bolsas con QR
                        </span>
                        @for (n of [1,2,3,4,5,6]; track n) {
                          <button type="button"
                                  class="w-7 h-7 rounded-lg font-black text-xs bg-white text-pink-700 border border-pink-200 hover:bg-pink-600 hover:text-white transition-all disabled:opacity-50"
                                  [disabled]="savingQuickBags()"
                                  (click)="generateQuickBags(order, n)">{{ n }}</button>
                        }
                        <button type="button"
                                class="px-2 h-7 rounded-lg font-bold text-[10px] bg-white text-purple-700 border border-purple-200 hover:bg-purple-600 hover:text-white disabled:opacity-50"
                                [disabled]="savingQuickBags()"
                                (click)="markWithoutBags(order)">Sin bolsas</button>
                        <button type="button"
                                class="px-2 h-7 text-xs font-bold text-pink-600 ml-auto inline-flex items-center justify-center"
                                aria-label="Cerrar selector de bolsas"
                                (click)="bagsEditFor.set(null)">
                          <app-icon name="x" [size]="13" />
                        </button>
                      </div>
                    } @else if (order.packagesConfirmed || (order.packageCount ?? 0) > 0) {
                      <button type="button"
                              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                              (click)="bagsEditFor.set(order.id)">
                        <app-icon name="shopping-bag" [size]="12" />
                        {{ (order.packageCount ?? 0) === 0 ? 'Sin bolsas' : bagLabel(order.packageCount ?? 0) }}
                      </button>
                    } @else {
                      <button type="button"
                              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                              (click)="bagsEditFor.set(order.id)">
                        <app-icon name="qr-code" [size]="12" />
                        Generar bolsas QR
                      </button>
                    }
                  </div>
                </div>

                <!-- Financials & Progress -->
                <div class="bg-gradient-to-br from-pink-50/80 via-rose-50/40 to-purple-50/30 rounded-2xl p-3.5 mb-3 border border-pink-100/70">
                  <div class="flex justify-between items-end mb-2">
                    <div>
                      <p class="text-[11px] text-pink-700 font-bold uppercase tracking-wider">Total ({{ order.itemsCount }} arts)</p>
                      <p class="text-2xl font-black text-pink-900">{{ order.total | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
                    </div>
                    <div class="text-right">
                      @if (order.balanceDue > 0) {
                        <span class="text-[11px] font-black text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-xl inline-block">
                          Resta: {{ order.balanceDue | currency:'MXN':'symbol-narrow':'1.0-0' }}
                        </span>
                      } @else if (order.amountPaid > 0) {
                        <span class="inline-flex items-center gap-1 text-[11px] font-black text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl">
                          <app-icon name="check-circle" [size]="13" />
                          Pagado
                        </span>
                      }
                    </div>
                  </div>
                  @if (order.total > 0) {
                    <div class="w-full h-2 bg-pink-100 rounded-full overflow-hidden">
                      <div class="h-full rounded-full transition-all duration-500"
                           [style.width]="getPaymentPercent(order) + '%'"
                           [class]="getPaymentPercent(order) >= 100 ? 'bg-emerald-500' : 'bg-gradient-to-r from-pink-500 to-rose-500'"></div>
                    </div>
                  }
                  @if (search && getMatchingItems(order).length > 0) {
                    <div class="mt-2.5 pt-2 border-t border-pink-100 flex flex-wrap gap-1">
                      @for (item of getMatchingItems(order).slice(0, 3); track item.id) {
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          <app-icon name="shopping-bag" [size]="11" />
                          {{ item.productName }}
                        </span>
                      }
                    </div>
                  }
                </div>

                <!-- Alerta: Entregado sin recibir pago -->
                @if (isUnpaidDelivered(order)) {
                  <div class="mb-3 p-3 bg-rose-50 border-2 border-rose-300 rounded-2xl space-y-2">
                    <div class="flex items-center justify-between gap-2">
                      <span class="inline-flex items-center gap-1 text-[11px] font-black text-rose-800">
                        <app-icon name="alert-triangle" [size]="13" />
                        Entregado sin pago
                      </span>
                      <span class="text-xs font-black text-rose-900">{{ order.balanceDue | currency:'MXN':'symbol-narrow' }}</span>
                    </div>
                    @if (order.unpaidDeliveryReason) {
                      <p class="text-[11px] text-rose-800 italic bg-white/80 px-2 py-1 rounded-lg">"{{ order.unpaidDeliveryReason }}"</p>
                    }
                    <button type="button"
                            class="btn-coquette w-full py-2 text-xs font-black bg-rose-600 hover:bg-rose-700 text-white"
                            (click)="openUnpaidShare(order)">
                      <app-icon name="banknote" [size]="14" />
                      Enviar recordatorio de cobro
                    </button>
                  </div>
                }

                <!-- Avisos de pago reportado inline -->
                @for (rep of getPendingReportsForOrder(order.id); track rep.id) {
                  <div class="mb-3 p-3 bg-amber-50 border-2 border-amber-300 rounded-2xl space-y-2">
                    <div class="flex items-center justify-between gap-2">
                      <span class="inline-flex items-center gap-1 text-[11px] font-black text-amber-900">
                        <app-icon name="bell" [size]="13" />
                        Reportó {{ rep.method }}
                      </span>
                      <span class="text-xs font-black text-emerald-700">{{ rep.amount | currency:'MXN':'symbol-narrow' }}</span>
                    </div>
                    <div class="grid grid-cols-2 gap-1.5">
                      <button type="button" [disabled]="reviewingReportId() === rep.id"
                              class="btn-coquette py-1.5 text-[11px] font-black bg-emerald-600 text-white"
                              (click)="confirmPaymentReport(rep)">
                        <app-icon name="check-circle" [size]="13" /> Confirmar
                      </button>
                      <button type="button" [disabled]="reviewingReportId() === rep.id"
                              class="btn-coquette py-1.5 text-[11px] font-black bg-white text-rose-700 border border-rose-200"
                              (click)="rejectPaymentReport(rep)">
                        <app-icon name="x-circle" [size]="13" /> Rechazar
                      </button>
                    </div>
                  </div>
                }

                <!-- Aviso rápido de pago confirmado -->
                @if (order.amountPaid > 0 && getPendingReportsForOrder(order.id).length === 0) {
                  <div class="mb-3 px-3 py-2 bg-emerald-50/80 border border-emerald-200 rounded-xl flex items-center justify-between gap-2">
                    <span class="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                      <app-icon [name]="order.balanceDue <= 0 ? 'check-circle' : 'wallet'" [size]="13" />
                      {{ order.balanceDue <= 0 ? 'Liquidado' : 'Abonado ' + (order.amountPaid | currency:'MXN':'symbol-narrow':'1.0-0') }}
                    </span>
                    <button type="button"
                            class="inline-flex items-center gap-1 text-[11px] font-black text-emerald-700 underline hover:text-emerald-900"
                            (click)="openPaymentConfirmedShare(order)">
                      <app-icon name="message-circle" [size]="13" />
                      Avisar pago
                    </button>
                  </div>
                }

                <!-- Actions -->
                <div class="flex flex-col gap-2 mt-auto">
                  <div class="grid grid-cols-[1fr_auto] gap-2">
                    <button type="button"
                            class="btn-coquette btn-pink py-2.5 text-sm font-black flex justify-center items-center gap-1.5"
                            (click)="selectOrder(order)">
                      <app-icon name="sparkles" [size]="15" />
                      Administrar
                    </button>
                    @if (isOrderMergeable(order)) {
                      <button type="button"
                              class="btn-coquette btn-outline-pink px-3 py-2.5 text-xs font-black"
                              title="Fusionar otro pedido en este"
                              (click)="selectOrder(order, 'merge')">
                        <app-icon name="shuffle" [size]="14" />
                        Fusionar
                      </button>
                    }
                  </div>
                  @if (order.status === 'Pending' || order.status === 'Confirmed') {
                    <div class="grid grid-cols-2 gap-2">
                      @if (order.status === 'Pending') {
                        <button type="button" class="btn-coquette btn-outline-pink py-2 text-xs font-black" (click)="updateStatus(order.id, 'Confirmed')">
                          <app-icon name="check-circle" [size]="14" /> Confirmar
                        </button>
                      }
                      <button type="button"
                              class="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 py-2 text-xs font-black text-rose-700 hover:bg-rose-100"
                              [class.col-span-2]="order.status !== 'Pending'"
                              (click)="updateStatus(order.id, 'Canceled')">
                        <app-icon name="ban" [size]="14" />
                        Cancelar
                      </button>
                    </div>
                  }
                </div>
              </div>
            </article>
          }
        </div>

        @if (orders().length === 0) {
          <div class="card-coquette p-12 text-center animate-bounce-in">
            <span class="icon-tile icon-tile-lg mx-auto mb-3" aria-hidden="true">
              <app-icon name="package" [size]="28" />
            </span>
            <p class="text-pink-800 font-bold">No se encontraron pedidos con estos filtros</p>
            <p class="text-pink-600 text-sm mt-1">Ajusta la búsqueda o crea un pedido nuevo.</p>
          </div>
        }

        @if (totalPages() > 1) {
          <div class="flex items-center justify-center gap-2 mt-4">
            <button type="button" class="btn-coquette btn-ghost text-sm" [disabled]="currentPage() <= 1" (click)="goToPage(currentPage() - 1)">
              <app-icon name="arrow-left" [size]="14" /> Anterior
            </button>
            <span class="text-sm text-pink-800 font-bold px-3">{{ currentPage() }} / {{ totalPages() }}</span>
            <button type="button" class="btn-coquette btn-ghost text-sm" [disabled]="currentPage() >= totalPages()" (click)="goToPage(currentPage() + 1)">
              Siguiente <app-icon name="arrow-right" [size]="14" />
            </button>
          </div>
        }
      }

      <!-- Modal Tipo de Cambio del Día -->
      @if (showExchangeRateModal()) {
        <div class="fixed inset-0 z-[120] bg-pink-950/40 backdrop-blur-sm flex items-center justify-center p-4" (click)="closeExchangeRateModal()">
          <div class="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl border border-pink-200" (click)="$event.stopPropagation()">
            <div class="flex items-center justify-between">
              <h3 class="text-base font-black text-pink-900 flex items-center gap-2">
                <app-icon name="banknote" [size]="18" class="text-pink-600" />
                Tipo de Cambio del Día
              </h3>
              <button type="button" class="w-8 h-8 rounded-full text-pink-700 hover:bg-pink-50 flex items-center justify-center" aria-label="Cerrar" (click)="closeExchangeRateModal()">
                <app-icon name="x" [size]="18" />
              </button>
            </div>
            <p class="text-xs text-pink-700 leading-relaxed">
              Define el tipo de cambio oficial MXN por 1 USD para las entregas de hoy.
            </p>
            <div>
              <label class="label-coquette" for="daily-exchange-rate">Valor en pesos por 1 USD</label>
              <div class="relative mt-1">
                <span class="absolute left-3 top-1/2 -translate-y-1/2 text-pink-600 font-bold">$</span>
                <input id="daily-exchange-rate" type="number" step="0.1" min="1" max="200"
                       class="input-coquette pl-8 font-black text-lg text-pink-900"
                       [(ngModel)]="tempExchangeRate" />
              </div>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" class="btn-coquette btn-ghost text-xs px-3 py-2" (click)="closeExchangeRateModal()">Cancelar</button>
              <button type="button" class="btn-coquette btn-pink text-xs px-4 py-2 font-black" (click)="saveExchangeRate()">
                <app-icon name="check" [size]="14" /> Guardar
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Smart Order Drawer -->
      @if (selectedOrder() && drawerOpen()) {
        <div class="fixed inset-0 z-[90] bg-pink-950/30 backdrop-blur-[5px]" (click)="closeDrawer()"></div>

        <aside role="dialog" aria-modal="true" aria-label="Detalle del pedido"
               class="rb-order-drawer fixed inset-y-0 right-0 z-[100] w-full md:w-[560px] lg:w-[660px] pt-[env(safe-area-inset-top)] bg-gradient-to-b from-white via-pink-50/20 to-rose-50/30 shadow-2xl flex flex-col rounded-none md:rounded-l-[2rem] overflow-hidden border-l border-pink-100">

          <!-- Drawer Header -->
          <div class="px-5 py-4 border-b border-pink-100 bg-gradient-to-r from-pink-100/70 via-rose-50/60 to-purple-50/40 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <h2 class="text-lg sm:text-xl font-black text-pink-900 flex items-center gap-2">
                    <app-icon name="package" [size]="20" class="text-pink-600" />
                    Pedido #{{ selectedOrder()!.orderNumber || selectedOrder()!.id }}
                  </h2>
                  <button type="button"
                          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-white text-pink-700 border border-pink-200 shadow-sm hover:bg-pink-50"
                          (click)="copyLink()">
                    <app-icon name="link" [size]="13" />
                    Copiar enlace
                  </button>
                </div>

                <div class="mt-2 flex items-center gap-2 cursor-pointer bg-white/80 rounded-xl px-3 py-2 border border-pink-100 hover:border-pink-300 transition-colors"
                     (click)="toggleClientEdit()" title="Editar datos de la clienta">
                  <div class="w-8 h-8 rounded-full bg-pink-200/80 text-pink-800 flex items-center justify-center shrink-0">
                    <app-icon name="user" [size]="15" />
                  </div>
                  <p class="text-sm text-pink-900 font-bold truncate flex-1">{{ selectedOrder()!.clientName }}</p>
                  <span class="inline-flex items-center gap-1 text-xs font-bold text-pink-700">
                    <app-icon name="edit" [size]="13" />
                    Editar
                  </span>
                </div>

                @if (selectedOrder()!.mergedIntoOrderId) {
                  <p class="mt-1 px-1 text-xs font-bold text-violet-700 inline-flex items-center gap-1">
                    <app-icon name="arrow-up-right" [size]="13" />
                    Integrado en pedido #{{ selectedOrder()!.mergedIntoOrderNumber ?? selectedOrder()!.mergedIntoOrderId }}
                  </p>
                }

                @if (showClientEdit()) {
                  <div class="mt-2 space-y-2 bg-white p-3.5 rounded-2xl border border-pink-200 shadow-sm">
                    <input class="input-coquette text-xs" [(ngModel)]="editClientData.name" placeholder="Nombre completo" />
                    <input class="input-coquette text-xs" [(ngModel)]="editClientData.phone" placeholder="Teléfono (10 dígitos)" />
                    <textarea class="input-coquette text-xs" [(ngModel)]="editClientData.address" placeholder="Dirección" rows="2"
                              appGoogleAutocomplete (placeChanged)="onAddressSelected($event)"></textarea>
                    <textarea class="input-coquette text-xs" [(ngModel)]="editClientData.alternativeAddress" placeholder="Dirección alternativa" rows="2"
                              appGoogleAutocomplete (placeChanged)="onAltAddressSelected($event)"></textarea>
                    <textarea class="input-coquette text-xs" [(ngModel)]="editClientData.deliveryInstructions" placeholder="Instrucciones de entrega" rows="2"></textarea>
                    <input class="input-coquette text-xs" [(ngModel)]="editClientData.facebookProfileUrl" placeholder="URL perfil de Facebook (opcional, para Messenger)" />
                    <select class="input-coquette text-xs" [(ngModel)]="editClientData.type">
                      <option value="Nueva">Nueva</option>
                      <option value="Frecuente">Frecuente</option>
                    </select>
                    <div class="flex justify-end gap-2">
                      <button type="button" class="text-xs font-bold text-pink-700 px-3 py-1.5" (click)="toggleClientEdit()">Cancelar</button>
                      <button type="button" class="btn-coquette btn-pink px-4 py-1.5 text-xs font-black" (click)="saveQuickClientEdit()">
                        <app-icon name="check" [size]="14" /> Guardar
                      </button>
                    </div>
                  </div>
                }
              </div>
              <button type="button"
                      class="w-10 h-10 shrink-0 rounded-full bg-white text-pink-800 hover:bg-pink-100 border border-pink-200 flex items-center justify-center font-bold"
                      aria-label="Cerrar pedido"
                      (click)="closeDrawer()">
                <app-icon name="x" [size]="18" />
              </button>
            </div>

            <!-- Pestañas del Drawer -->
            <nav class="rb-drawer-tabs" aria-label="Secciones del pedido">
              <button type="button" class="rb-drawer-tab" [class.is-active]="drawerTab() === 'items'" (click)="drawerTab.set('items')">
                <app-icon name="shopping-bag" [size]="14" /> Artículos ({{ selectedOrder()!.itemsCount }})
              </button>
              <button type="button" class="rb-drawer-tab" [class.is-active]="drawerTab() === 'payment'" (click)="drawerTab.set('payment')">
                <app-icon name="wallet" [size]="14" /> Pagos
              </button>
              <button type="button" class="rb-drawer-tab" [class.is-active]="drawerTab() === 'delivery'" (click)="drawerTab.set('delivery')">
                <app-icon name="truck" [size]="14" /> Entrega y QR
              </button>
              <button type="button" class="rb-drawer-tab" [class.is-active]="drawerTab() === 'summary'" (click)="drawerTab.set('summary')">
                <app-icon name="clipboard" [size]="14" /> Estatus
              </button>
              <button type="button" class="rb-drawer-tab" [class.is-active]="drawerTab() === 'merge'" (click)="openMergeTab()">
                <app-icon name="shuffle" [size]="14" /> Fusionar
              </button>
            </nav>
          </div>

          <!-- Drawer Body -->
          <div class="flex-1 overflow-y-auto px-5 py-4 space-y-4">

            <!-- TAB: ESTATUS / RESUMEN -->
            @if (drawerTab() === 'summary') {
              <div class="bg-white/90 rounded-2xl p-4 border border-pink-100 shadow-sm space-y-3">
                <h4 class="text-xs font-black text-pink-700 uppercase tracking-widest flex items-center gap-1.5">
                  <app-icon name="tag" [size]="14" />
                  Estatus del Pedido
                </h4>
                <div class="flex flex-wrap gap-2">
                  @for (st of ['Pending', 'Confirmed', 'Shipped', 'InRoute', 'Delivered', 'Postponed', 'Canceled']; track st) {
                    <button type="button"
                            class="px-3 py-2 rounded-xl text-xs font-bold border transition-all"
                            [class]="selectedOrder()!.status === st ? 'bg-pink-600 text-white border-pink-600 shadow-sm' : 'bg-white text-pink-800 border-pink-200 hover:bg-pink-50'"
                            (click)="updateStatus(selectedOrder()!.id, st)">
                      {{ getStatusLabel(st) }}
                    </button>
                  }
                </div>
              </div>

              <div class="bg-white/90 rounded-2xl p-4 border border-pink-100 shadow-sm grid grid-cols-3 gap-3 text-center">
                <div>
                  <p class="text-[10px] font-black uppercase text-pink-600">Total</p>
                  <p class="text-lg font-black text-pink-900">{{ selectedOrder()!.total | currency:'MXN':'symbol-narrow' }}</p>
                </div>
                <div>
                  <p class="text-[10px] font-black uppercase text-emerald-700">Pagado</p>
                  <p class="text-lg font-black text-emerald-700">{{ selectedOrder()!.amountPaid | currency:'MXN':'symbol-narrow' }}</p>
                </div>
                <div>
                  <p class="text-[10px] font-black uppercase text-rose-700">Resta</p>
                  <p class="text-lg font-black text-rose-700">{{ selectedOrder()!.balanceDue | currency:'MXN':'symbol-narrow' }}</p>
                </div>
              </div>
            }

            <!-- TAB: ARTÍCULOS -->
            @if (drawerTab() === 'items') {
              <div class="bg-white/90 rounded-2xl p-4 border border-pink-100 shadow-sm space-y-3">
                <div class="flex items-center justify-between">
                  <h4 class="text-xs font-black text-pink-700 uppercase tracking-widest flex items-center gap-1.5">
                    <app-icon name="shopping-bag" [size]="14" />
                    Artículos ({{ selectedOrder()!.itemsCount }})
                  </h4>
                </div>

                <div class="space-y-2.5" [class.opacity-50]="isProcessingItem()">
                  @for (item of selectedOrder()!.items; track item.id) {
                    <div class="bg-pink-50/40 rounded-2xl p-3 border border-pink-100 space-y-2">
                      <div class="flex items-start justify-between gap-2">
                        <div class="flex-1 min-w-0">
                          <input type="text" [(ngModel)]="item.productName"
                                 (change)="updateItemQty(item.id, item.quantity, item.productName, item.unitPrice)"
                                 class="w-full bg-transparent border-b border-transparent focus:border-pink-400 font-black text-pink-900 text-sm outline-none py-0.5" />
                          @if (item.originalClientName) {
                            <span class="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700">
                              <app-icon name="user" [size]="12" />
                              Pedido original de {{ item.originalClientName }}
                            </span>
                          }
                        </div>
                        <button type="button" class="text-rose-500 hover:bg-rose-50 w-8 h-8 rounded-full flex items-center justify-center shrink-0" (click)="removeItem(item.id)" title="Eliminar artículo" aria-label="Eliminar artículo">
                          <app-icon name="trash" [size]="15" />
                        </button>
                      </div>
                      <div class="flex items-center justify-between gap-2">
                        <div class="inline-flex items-center rounded-xl border border-pink-200 bg-white overflow-hidden">
                          <button type="button" class="w-8 h-8 font-black text-pink-700 hover:bg-pink-50" (click)="updateItemQty(item.id, item.quantity - 1, item.productName, item.unitPrice)">−</button>
                          <span class="w-9 text-center font-black text-sm text-pink-900">{{ item.quantity }}</span>
                          <button type="button" class="w-8 h-8 font-black text-pink-700 hover:bg-pink-50" (click)="updateItemQty(item.id, item.quantity + 1, item.productName, item.unitPrice)">+</button>
                        </div>
                        <div class="flex items-center gap-2">
                          <label class="text-xs text-pink-700 font-bold">
                            $
                            <input type="number" [(ngModel)]="item.unitPrice" step="0.5"
                                   (change)="updateItemQty(item.id, item.quantity, item.productName, item.unitPrice)"
                                   class="w-16 bg-white border border-pink-200 rounded-lg px-1.5 py-1 text-right text-xs font-bold text-pink-900" />
                          </label>
                          <span class="font-black text-pink-900 text-sm min-w-16 text-right">{{ item.lineTotal | currency:'MXN':'symbol-narrow' }}</span>
                        </div>
                      </div>
                    </div>
                  }

                  <!-- Agregar nuevo artículo -->
                  <div class="bg-pink-50/60 rounded-2xl p-3.5 border-2 border-dashed border-pink-200 space-y-2">
                    <p class="text-xs font-black text-pink-700 flex items-center gap-1.5">
                      <app-icon name="plus" [size]="13" />
                      Agregar artículo
                    </p>
                    <input type="text" class="input-coquette py-2 text-sm" placeholder="Nombre del artículo" [(ngModel)]="newItemName" />
                    <div class="grid grid-cols-[1fr_72px_68px] gap-2">
                      <input type="number" class="input-coquette py-2 text-sm" placeholder="Precio $" [(ngModel)]="newItemPrice" min="0" />
                      <input type="number" class="input-coquette py-2 text-sm text-center" placeholder="Cant." [(ngModel)]="newItemQty" min="1" />
                      <button type="button" class="btn-coquette btn-pink text-xs font-black"
                              [disabled]="!newItemName.trim() || newItemPrice <= 0 || newItemQty < 1"
                              (click)="addNewItem()">Agregar</button>
                    </div>
                  </div>
                </div>
              </div>
            }

            <!-- TAB: ENTREGA Y ETIQUETAS QR -->
            @if (drawerTab() === 'delivery') {
              <!-- Tipo de entrega -->
              <div class="bg-white/90 rounded-2xl p-4 border border-pink-100 shadow-sm space-y-3">
                <h4 class="text-xs font-black text-pink-700 uppercase tracking-widest flex items-center gap-1.5">
                  <app-icon name="truck" [size]="14" />
                  Tipo de entrega
                </h4>
                <div class="grid grid-cols-2 gap-2">
                  <button type="button" class="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-black transition-all"
                          [class]="selectedOrder()!.orderType === 'Delivery' ? 'bg-pink-600 text-white border-pink-600' : 'bg-white text-pink-800 border-pink-200'"
                          (click)="changeOrderType('Delivery')">
                    <app-icon name="truck" [size]="14" /> A Domicilio
                  </button>
                  <button type="button" class="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-black transition-all"
                          [class]="selectedOrder()!.orderType === 'PickUp' ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-pink-800 border-pink-200'"
                          (click)="changeOrderType('PickUp')">
                    <app-icon name="shopping-bag" [size]="14" /> Pick Up
                  </button>
                </div>
              </div>

              <!-- Horario acordado (Fecha + Hora exacta + Ventana flexible) -->
              <div class="bg-white/90 rounded-2xl p-4 border border-pink-100 shadow-sm space-y-3">
                <div>
                  <h4 class="text-xs font-black text-pink-700 uppercase tracking-widest flex items-center gap-1.5">
                    <app-icon name="calendar" [size]="14" />
                    Horario acordado
                  </h4>
                  <p class="text-[11px] text-pink-600 mt-0.5">Se muestra en la ruta y en el enlace de la clienta.</p>
                </div>
                <div class="grid grid-cols-2 gap-2.5">
                  <div>
                    <label class="label-coquette text-[11px]" for="schedule-date">Fecha</label>
                    <input id="schedule-date" type="date" class="input-coquette text-xs py-2 w-full" [(ngModel)]="scheduleDateDraft" />
                  </div>
                  <div>
                    <label class="label-coquette text-[11px]" for="schedule-time">Hora exacta</label>
                    <input id="schedule-time" type="time" class="input-coquette text-xs py-2 w-full" [(ngModel)]="scheduleTimeDraft" />
                  </div>
                </div>
                <div>
                  <label class="label-coquette text-[11px]" for="schedule-window">Ventana u horario flexible (opcional)</label>
                  <input id="schedule-window" type="text" maxlength="120" class="input-coquette text-xs py-2 w-full"
                         [(ngModel)]="deliveryTimeDraft" placeholder="Ej. entre 5:30 y 6:30 pm; llamar al llegar" />
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button type="button" class="btn-coquette btn-pink py-2.5 text-xs font-black" [disabled]="savingDeliverySchedule()" (click)="saveDeliverySchedule()">
                    {{ savingDeliverySchedule() ? 'Guardando…' : 'Guardar horario' }}
                  </button>
                  <button type="button" class="btn-coquette btn-outline-pink py-2.5 text-xs font-bold" [disabled]="savingDeliverySchedule()" (click)="resetDeliverySchedule()">
                    Fecha automática
                  </button>
                </div>
              </div>

              <!-- Instrucciones, Dirección Alternativa y Envío -->
              <div class="bg-white/90 rounded-2xl p-4 border border-pink-100 shadow-sm space-y-3">
                <div>
                  <label class="label-coquette text-[11px] inline-flex items-center gap-1.5">
                    <app-icon name="map-pin" [size]="13" />
                    Instrucciones de entrega
                  </label>
                  <textarea class="input-coquette text-xs py-2 w-full" rows="2"
                            [(ngModel)]="selectedOrder()!.deliveryInstructions"
                            placeholder="Señas del domicilio..."
                            (change)="updateOrderInstructions()"></textarea>
                </div>
                <div>
                  <label class="label-coquette text-[11px] inline-flex items-center gap-1.5">
                    <app-icon name="home" [size]="13" />
                    Dirección alternativa
                  </label>
                  <input class="input-coquette text-xs py-2 w-full"
                         [(ngModel)]="selectedOrder()!.alternativeAddress"
                         placeholder="Ej. Oficina / casa de su mamá..."
                         (change)="updateOrderInstructions()" />
                </div>
                <div class="flex items-center justify-between gap-3 pt-2 border-t border-pink-100">
                  <div>
                    <p class="text-[11px] font-black text-pink-700 uppercase flex items-center gap-1">
                      <app-icon name="truck" [size]="13" />
                      Costo de envío
                    </p>
                    <p class="text-xs font-bold text-pink-900">Actual: {{ selectedOrder()!.shippingCost | currency:'MXN':'symbol-narrow' }}</p>
                  </div>
                  <div class="flex items-center gap-2">
                    <input type="number" class="input-coquette py-1.5 px-2 text-sm w-24 text-center" [ngModel]="selectedOrder()!.shippingCost" #shippingCostInput />
                    <button type="button" class="btn-coquette btn-pink px-3 py-2 text-xs font-black" (click)="updateShippingCost(shippingCostInput.value)">Aplicar</button>
                  </div>
                </div>
              </div>

              <!-- Bolsas Anti-Pérdidas con QR -->
              <div class="bg-white/90 rounded-2xl p-4 border border-pink-100 shadow-sm space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <h4 class="text-xs font-black text-pink-700 uppercase tracking-widest flex items-center gap-1.5">
                    <app-icon name="qr-code" [size]="14" />
                    Bolsas y Etiquetas QR
                  </h4>
                  @if (packages().length > 1) {
                    <button type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-100 text-purple-800 text-xs font-black" (click)="openLabelEditor()">
                      <app-icon name="printer" [size]="14" />
                      Imprimir Todas ({{ packages().length }})
                    </button>
                  }
                </div>

                @if (isLoadingPackages()) {
                  <div class="shimmer h-12 rounded-xl w-full"></div>
                } @else {
                  @if (missingPackages() > 0) {
                    <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center gap-2">
                      <p class="grow text-xs font-bold text-rose-700">
                        Declaraste {{ bagLabel(selectedOrder()!.packageCount ?? 0) }}, faltan {{ missingPackages() }} con QR.
                      </p>
                      <button type="button" class="btn-coquette btn-pink px-3 py-1.5 text-xs font-black" (click)="generatePackages(missingPackages())">
                        Generar faltantes
                      </button>
                    </div>
                  }

                  <div class="space-y-2">
                    @for (pkg of packages(); track pkg.id) {
                      <div class="flex items-center justify-between p-2.5 bg-pink-50/40 rounded-xl border border-pink-100">
                        <div class="flex items-center gap-2.5 min-w-0">
                          <span class="icon-tile icon-tile-sm" aria-hidden="true">
                            <app-icon name="shopping-bag" [size]="15" />
                          </span>
                          <div class="min-w-0">
                            <p class="text-xs font-black text-pink-900">Bolsa {{ pkg.packageNumber }} <span class="font-semibold text-pink-600">({{ pkg.status }})</span></p>
                            <p class="text-[10px] font-mono text-pink-700 truncate">{{ pkg.qrCodeValue }}</p>
                          </div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                          <button type="button" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-pink-100 text-pink-800 text-xs font-black hover:bg-pink-200" (click)="openLabelEditor(pkg)">
                            <app-icon name="printer" [size]="13" />
                            Imprimir
                          </button>
                          @if (pkg.status === 'Packed') {
                            <button type="button" class="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center hover:bg-rose-100"
                                    title="Borrar bolsa" aria-label="Borrar bolsa" (click)="deletePackage(pkg)">
                              <app-icon name="trash" [size]="14" />
                            </button>
                          }
                        </div>
                      </div>
                    }
                  </div>

                  <div class="flex items-center gap-2 bg-pink-50/60 p-3 rounded-xl border border-pink-100">
                    <input type="number" class="input-coquette py-1.5 px-2 w-20 text-sm text-center" [(ngModel)]="packagesToGenerate" min="1" max="50" />
                    <button type="button" class="btn-coquette btn-pink flex-1 py-2 text-xs font-black"
                            [disabled]="isLoadingPackages() || packagesToGenerate < 1"
                            (click)="generatePackages(packagesToGenerate)">
                      {{ packages().length > 0 ? '+ Agregar Bolsas QR' : 'Generar Bolsas QR' }}
                    </button>
                  </div>
                }
              </div>
            }

            <!-- TAB: PAGOS Y PUNTOS -->
            @if (drawerTab() === 'payment') {
              @if (getPendingReportsForOrder(selectedOrder()!.id).length > 0) {
                <div class="bg-amber-50 rounded-2xl p-4 border-2 border-amber-300 space-y-2.5">
                  <h4 class="text-xs font-black text-amber-900 uppercase flex items-center gap-1.5">
                    <app-icon name="bell" [size]="14" />
                    Avisos de pago por confirmar
                  </h4>
                  @for (rep of getPendingReportsForOrder(selectedOrder()!.id); track rep.id) {
                    <div class="bg-white rounded-xl p-3 border border-amber-200 space-y-2">
                      <div class="flex justify-between items-center">
                        <span class="text-xs font-black text-pink-900">{{ rep.method }} {{ rep.reference ? '· ' + rep.reference : '' }}</span>
                        <span class="text-sm font-black text-emerald-700">{{ rep.amount | currency:'MXN':'symbol-narrow' }}</span>
                      </div>
                      @if (rep.proofImageUrl) {
                        <a [href]="rep.proofImageUrl" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-xs font-bold text-violet-700 underline">
                          <app-icon name="camera" [size]="13" /> Ver comprobante
                        </a>
                      }
                      <div class="grid grid-cols-2 gap-2">
                        <button type="button" class="btn-coquette py-2 text-xs font-black bg-emerald-600 text-white" (click)="confirmPaymentReport(rep)">
                          <app-icon name="check-circle" [size]="13" /> Confirmar
                        </button>
                        <button type="button" class="btn-coquette py-2 text-xs font-black bg-rose-50 text-rose-700 border border-rose-200" (click)="rejectPaymentReport(rep)">
                          <app-icon name="x-circle" [size]="13" /> Rechazar
                        </button>
                      </div>
                    </div>
                  }
                </div>
              }

              <div class="bg-white/90 rounded-2xl p-4 border border-pink-100 shadow-sm space-y-3">
                <div class="flex items-center justify-between">
                  <h4 class="text-xs font-black text-pink-700 uppercase tracking-widest flex items-center gap-1.5">
                    <app-icon name="wallet" [size]="14" />
                    Cobros Express
                  </h4>
                  <div class="text-right bg-rose-50 px-3 py-1 rounded-xl border border-rose-200">
                    <p class="text-[9px] font-bold uppercase text-rose-600">Restante</p>
                    <p class="text-base font-black text-rose-700">{{ selectedOrder()!.balanceDue | currency:'MXN':'symbol-narrow' }}</p>
                  </div>
                </div>

                <div class="flex gap-2">
                  <div class="relative flex-1">
                    <span class="absolute left-3 top-1/2 -translate-y-1/2 text-pink-700 font-bold">$</span>
                    <input type="number" class="input-coquette pl-8 py-2.5 font-bold text-pink-900" [(ngModel)]="paymentAmount" placeholder="Monto" min="1" step="0.5" />
                  </div>
                  <input type="date" class="input-coquette py-2.5 px-3 text-xs text-pink-900 w-36" [(ngModel)]="paymentDate" title="Fecha del pago" />
                </div>

                <div class="grid grid-cols-3 gap-2">
                  <button type="button" class="inline-flex min-h-11 items-center justify-center gap-1.5 py-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 font-black text-xs hover:bg-emerald-100" (click)="paymentMethod = 'Efectivo'; addPayment()">
                    <app-icon name="banknote" [size]="14" /> Efectivo
                  </button>
                  <button type="button" class="inline-flex min-h-11 items-center justify-center gap-1.5 py-2.5 rounded-2xl border border-blue-200 bg-blue-50 text-blue-800 font-black text-xs hover:bg-blue-100" (click)="paymentMethod = 'Transferencia'; addPayment()">
                    <app-icon name="landmark" [size]="14" /> Transf.
                  </button>
                  <button type="button" class="inline-flex min-h-11 items-center justify-center gap-1.5 py-2.5 rounded-2xl border border-purple-200 bg-purple-50 text-purple-800 font-black text-xs hover:bg-purple-100" (click)="paymentMethod = 'Tarjeta'; addPayment()">
                    <app-icon name="credit-card" [size]="14" /> Tarjeta
                  </button>
                </div>

                @if (selectedOrder()!.payments.length) {
                  <div class="pt-3 border-t border-pink-100 space-y-2">
                    <p class="text-[10px] font-black text-pink-700 uppercase tracking-widest flex items-center gap-1.5">
                      <app-icon name="receipt" [size]="12" />
                      Historial de Pagos
                    </p>
                    @for (p of selectedOrder()!.payments; track p.id) {
                      <div class="flex items-center justify-between gap-2 text-xs bg-pink-50/40 rounded-xl px-3 py-2 border border-pink-100">
                        <div class="min-w-0">
                          <p class="font-black text-pink-900">{{ p.method }}</p>
                          <p class="text-[10px] text-pink-700 flex items-center gap-1">
                            <app-icon name="calendar" [size]="11" />
                            {{ p.date | date:'dd MMM yyyy' }} · {{ p.registeredBy || 'Admin' }}
                          </p>
                          @if (p.notes) {
                            <p class="text-[10px] text-pink-600 truncate">{{ p.notes }}</p>
                          }
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                          <span class="font-black text-pink-900">{{ p.amount | currency:'MXN':'symbol-narrow' }}</span>
                          <button type="button"
                                  class="w-8 h-8 rounded-full border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center disabled:opacity-40"
                                  [disabled]="removingPaymentId() !== null"
                                  title="Quitar este pago"
                                  aria-label="Quitar este pago"
                                  (click)="removePayment(p)">
                            <app-icon [name]="removingPaymentId() === p.id ? 'hourglass' : 'trash'" [size]="14" />
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>

              <!-- Canje de Puntos -->
              <div class="bg-white/90 rounded-2xl p-4 border border-violet-100 shadow-sm space-y-3">
                <div class="flex items-center justify-between">
                  <h4 class="text-xs font-black text-violet-700 uppercase tracking-widest flex items-center gap-1.5">
                    <app-icon name="gem" [size]="14" />
                    Canjear Puntos
                  </h4>
                  <span class="px-3 py-1 rounded-xl bg-violet-50 border border-violet-200 text-xs font-black text-violet-800">{{ selectedOrder()!.clientPoints ?? 0 }} pts</span>
                </div>
                @if (rewards().length === 0) {
                  <p class="text-xs text-pink-600">Sin premios configurados todavía.</p>
                } @else {
                  <div class="space-y-2">
                    @for (r of rewards(); track r.id) {
                      @if (canAfford(r)) {
                        <button type="button"
                                class="w-full flex items-center gap-3 p-3 rounded-2xl border border-violet-200 bg-white hover:bg-violet-50 text-left disabled:opacity-50"
                                [disabled]="redeeming()"
                                (click)="redeemReward(r)">
                          <span class="icon-tile icon-tile-sm icon-tile-violet" aria-hidden="true">
                            <app-icon name="gift" [size]="17" />
                          </span>
                          <div class="flex-1 min-w-0">
                            <p class="font-black text-violet-900 text-sm">{{ r.name }}</p>
                            <p class="text-xs text-violet-700 truncate">{{ r.description }}</p>
                          </div>
                          <span class="px-2.5 py-1 rounded-full bg-violet-600 text-white text-xs font-black">{{ r.pointsCost }} pts</span>
                        </button>
                      }
                    }
                    @if (!hasAnyAffordable()) {
                      <p class="text-xs text-pink-600 text-center py-1">Aún no alcanza para ningún premio.</p>
                    }
                  </div>
                }
              </div>
            }

            <!-- TAB: FUSIONAR PEDIDOS (MISMA CLIENTA O 2 CLIENTAS / CAMBIO DE NOMBRE EN FACEBOOK) -->
            @if (drawerTab() === 'merge') {
              <section class="bg-white/95 rounded-2xl p-4 border-2 border-violet-200 shadow-sm space-y-3.5">
                <div>
                  <p class="text-[10px] font-black uppercase tracking-widest text-violet-700 flex items-center gap-1.5">
                    <app-icon name="shuffle" [size]="12" />
                    Fusión de pedidos
                  </p>
                  <h4 class="text-base font-black text-pink-900">Unir otro pedido dentro del #{{ selectedOrder()!.orderNumber || selectedOrder()!.id }}</h4>
                  <p class="text-xs text-pink-700 mt-1 leading-relaxed">
                    Funciona tanto si son <strong>2 pedidos de la misma clienta</strong> como si son de <strong>2 clientas distintas</strong> (por ejemplo, cuando una clienta cambió su nombre en Facebook y quedó registrada dos veces).
                  </p>
                </div>

                @if (!canMergeSelectedOrder()) {
                  <p class="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs font-bold text-amber-900">
                    Solo los pedidos pendientes, confirmados o pospuestos (y que no estén en una bolsa consolidada) pueden recibir una fusión.
                  </p>
                } @else {
                  <div class="flex gap-2">
                    <input id="merge-order-search"
                           class="input-coquette flex-1 text-sm"
                           type="search"
                           placeholder="Buscar por clienta, alias, teléfono, artículo o #pedido"
                           [ngModel]="mergeSearch()"
                           (ngModelChange)="mergeSearch.set($event)"
                           (keyup.enter)="searchMergeCandidates(1)"
                           [disabled]="loadingMergeCandidates() || mergingOrders()" />
                    <button type="button" class="btn-coquette btn-outline-pink px-4 text-xs font-black"
                            (click)="searchMergeCandidates(1)"
                            [disabled]="loadingMergeCandidates() || mergingOrders()">Buscar</button>
                  </div>

                  @if (loadingMergeCandidates()) {
                    <p class="rounded-xl bg-pink-50 px-3 py-3 text-xs font-bold text-pink-800">Buscando pedidos elegibles…</p>
                  } @else if (mergeCandidateError()) {
                    <p class="rounded-xl bg-rose-50 border border-rose-200 px-3 py-3 text-xs font-bold text-rose-800">{{ mergeCandidateError() }}</p>
                  } @else if (mergeCandidates().length === 0) {
                    <p class="rounded-xl bg-pink-50 px-3 py-3 text-xs text-pink-800">No hay otros pedidos elegibles con esta búsqueda (recuerda que el pedido de origen no debe tener bolsas QR generadas).</p>
                  } @else {
                    <div class="space-y-2 max-h-60 overflow-y-auto pr-1">
                      @for (candidate of mergeCandidates(); track candidate.id) {
                        <button type="button"
                                class="w-full rounded-xl border p-3 text-left transition-all"
                                [class.border-violet-500]="selectedMergeSource()?.id === candidate.id"
                                [class.bg-violet-50]="selectedMergeSource()?.id === candidate.id"
                                [class.border-pink-100]="selectedMergeSource()?.id !== candidate.id"
                                [class.bg-white]="selectedMergeSource()?.id !== candidate.id"
                                (click)="selectMergeSource(candidate)">
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-black text-sm text-pink-900 truncate">{{ candidate.clientName }}</span>
                            <span class="text-xs font-black text-pink-700 shrink-0">#{{ candidate.orderNumber || candidate.id }}</span>
                          </div>
                          <div class="mt-1 flex items-center justify-between gap-2 text-[11px] text-pink-700">
                            <span>{{ candidate.itemsCount }} arts · {{ getStatusLabel(candidate.status) }}</span>
                            <span class="font-bold">Debe {{ candidate.balanceDue | currency:'MXN':'symbol-narrow' }}</span>
                          </div>
                          <span class="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black"
                                [class]="candidate.clientId === selectedOrder()!.clientId ? 'bg-emerald-100 text-emerald-800' : 'bg-violet-100 text-violet-800'">
                            <app-icon [name]="candidate.clientId === selectedOrder()!.clientId ? 'check' : 'users'" [size]="11" />
                            {{ candidate.clientId === selectedOrder()!.clientId ? 'Misma clienta' : 'Ficha de clienta distinta' }}
                          </span>
                        </button>
                      }
                    </div>

                    @if (mergeCandidatePageCount() > 1) {
                      <div class="flex items-center justify-between text-xs text-pink-800">
                        <button type="button" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-pink-200 font-bold disabled:opacity-40"
                                [disabled]="mergeCandidatePage() <= 1"
                                (click)="searchMergeCandidates(mergeCandidatePage() - 1)">
                          <app-icon name="arrow-left" [size]="13" /> Anterior
                        </button>
                        <span>Página {{ mergeCandidatePage() }} de {{ mergeCandidatePageCount() }}</span>
                        <button type="button" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-pink-200 font-bold disabled:opacity-40"
                                [disabled]="mergeCandidatePage() >= mergeCandidatePageCount()"
                                (click)="searchMergeCandidates(mergeCandidatePage() + 1)">
                          Siguiente <app-icon name="arrow-right" [size]="13" />
                        </button>
                      </div>
                    }
                  }

                  @if (selectedMergeSource(); as source) {
                    <div class="rounded-2xl border-2 border-violet-300 bg-violet-50/70 p-3.5 space-y-3">
                      <div>
                        <p class="text-sm font-black text-violet-950">Fusionar #{{ source.orderNumber || source.id }} ({{ source.clientName }}) → #{{ selectedOrder()!.orderNumber || selectedOrder()!.id }}</p>
                        <p class="text-xs text-violet-900 mt-1">
                          Se moverán <strong>{{ source.itemsCount }} artículos</strong>, pagos y avisos de pago. El pedido origen quedará cancelado conservando su historial.
                        </p>
                      </div>

                      <!-- Cuando son 2 fichas distintas de Client: elegir si son la MISMA persona (cambio de nombre FB) o 2 personas distintas -->
                      @if (source.clientId !== selectedOrder()!.clientId) {
                        <div class="space-y-2 bg-white rounded-xl p-3 border border-violet-200">
                          <p class="text-[11px] font-black uppercase tracking-wider text-violet-800">¿Quiénes son estas 2 clientas?</p>

                          <label class="flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors"
                                 [class.border-violet-500]="mergeClientsTogether()"
                                 [class.bg-violet-50]="mergeClientsTogether()"
                                 [class.border-pink-100]="!mergeClientsTogether()">
                            <input type="radio" name="mergeClientMode" class="mt-0.5" [checked]="mergeClientsTogether()" (change)="mergeClientsTogether.set(true)" />
                            <span class="text-xs leading-snug text-pink-950">
                              <strong class="flex items-center gap-1.5 text-violet-900">
                                <app-icon name="user" [size]="13" />
                                Son la misma persona (cambió nombre en Facebook)
                              </strong>
                              Además de unir los pedidos, fusiona ambas fichas en <strong>una sola clienta</strong>, suma sus puntos, reasigna sus otros pedidos y guarda el otro nombre como <strong>alias</strong> para reconocerla siempre.
                            </span>
                          </label>

                          @if (mergeClientsTogether()) {
                            <label class="ml-6 flex items-start gap-2 rounded-lg bg-pink-50/80 px-2.5 py-2 text-xs text-pink-900 cursor-pointer">
                              <input type="checkbox" class="mt-0.5" [ngModel]="useSourceClientName()" (ngModelChange)="useSourceClientName.set($event)" />
                              <span>
                                Conservar <strong>«{{ source.clientName }}»</strong> como nombre principal actual (y guardar «{{ selectedOrder()!.clientName }}» como alias).
                              </span>
                            </label>
                          }

                          <label class="flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors"
                                 [class.border-violet-500]="!mergeClientsTogether()"
                                 [class.bg-violet-50]="!mergeClientsTogether()"
                                 [class.border-pink-100]="mergeClientsTogether()">
                            <input type="radio" name="mergeClientMode" class="mt-0.5" [checked]="!mergeClientsTogether()" (change)="mergeClientsTogether.set(false); useSourceClientName.set(false)" />
                            <span class="text-xs leading-snug text-pink-950">
                              <strong class="flex items-center gap-1.5 text-pink-900">
                                <app-icon name="users" [size]="13" />
                                Son 2 clientas distintas (solo juntar en un mismo pedido)
                              </strong>
                              Mantiene las 2 fichas separadas y etiqueta los artículos movidos con el nombre de {{ source.clientName }}.
                            </span>
                          </label>
                        </div>
                      }

                      <button type="button"
                              class="btn-coquette btn-pink w-full py-3 text-sm font-black"
                              [disabled]="mergingOrders()"
                              (click)="mergeSelectedOrders()">
                        <app-icon name="shuffle" [size]="15" />
                        {{ mergingOrders() ? 'Fusionando…' : (source.clientId !== selectedOrder()!.clientId && mergeClientsTogether() ? 'Fusionar pedidos y unificar clienta' : 'Fusionar al pedido #' + (selectedOrder()!.orderNumber || selectedOrder()!.id)) }}
                      </button>
                    </div>
                  }

                  <p class="text-[11px] text-pink-700 bg-pink-50/70 rounded-xl px-3 py-2 flex items-start gap-2">
                    <app-icon name="lightbulb" [size]="15" class="mt-0.5 shrink-0 text-pink-600" />
                    <span>¿Solo quieres mandar varios pedidos juntos en una parada manteniendo sus cuentas y saldos por separado? Usa <a routerLink="/admin/order-consolidations" class="font-black text-pink-800 underline" (click)="closeDrawer()">Agrupar en bolsas</a>.</span>
                  </p>
                }
              </section>
            }

            <div class="h-12"></div>
          </div>

          <!-- Drawer Bottom Toolbar -->
          <div class="bg-white/95 border-t border-pink-100 px-4 pt-3 pb-[calc(0.9rem+env(safe-area-inset-bottom))] shrink-0 flex items-center justify-between gap-2">
            <div>
              <span class="block text-[9px] text-pink-700 font-black uppercase tracking-widest">Total</span>
              <span class="text-xl font-black text-pink-900">{{ selectedOrder()!.total | currency:'MXN':'symbol-narrow' }}</span>
            </div>
            <div class="flex gap-1.5">
              <button type="button" class="w-11 h-11 rounded-2xl bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center hover:bg-purple-100" title="Copiar enlace" aria-label="Copiar enlace" (click)="copyLink()">
                <app-icon name="link" [size]="18" />
              </button>
              <button type="button" class="w-11 h-11 rounded-2xl bg-pink-50 text-pink-700 border border-pink-200 flex items-center justify-center hover:bg-pink-100" title="Enviar enlace por WhatsApp o Messenger" aria-label="Enviar enlace" (click)="shareOrderLink()">
                <app-icon name="mail" [size]="18" />
              </button>
              <button type="button" class="w-11 h-11 rounded-2xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center hover:bg-blue-100" title="Avisar en camino" aria-label="Avisar en camino" (click)="sendWaOnRoute()">
                <app-icon name="truck" [size]="18" />
              </button>
              <button type="button" class="w-11 h-11 rounded-2xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center hover:bg-rose-100 disabled:opacity-40"
                      title="Solicitar pago" aria-label="Solicitar pago"
                      [disabled]="selectedOrder()!.balanceDue <= 0"
                      (click)="sendPaymentReminder()">
                <app-icon name="banknote" [size]="18" />
              </button>
              <button type="button" class="w-11 h-11 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center hover:bg-amber-100" title="Regalo cumpleaños" aria-label="Regalo cumpleaños" (click)="applyBirthdayGift()">
                <app-icon name="gift" [size]="18" />
              </button>
            </div>
          </div>
        </aside>
      }

      @if (universalPrintPackageIds().length > 0) {
        <app-universal-print-modal
          kind="OrderPackage"
          [title]="universalPrintTitle()"
          [packageIds]="universalPrintPackageIds()"
          (closed)="closeLabelEditor()" />
      }

      @if (showLabelEditor() && labelEditorPackage() && selectedOrder(); as order) {
        <app-label-editor
          [order]="order"
          [packageData]="labelEditorPackage()!"
          [packages]="packages()"
          [businessName]="theme.name() || 'Neni’s App'"
          [logoUrl]="theme.logoUrl()"
          (closed)="closeLabelEditor()"
          (printRequested)="handleLabelPrint($event)" />
      }

      <div style="position: fixed; left: -9999px; top: 0; z-index: -1;">
        @if (selectedOrder()) {
          <app-birthday-coupon #birthdayCoupon [clientName]="selectedOrder()!.clientName"></app-birthday-coupon>
        }
      </div>

      @if (showPrintPreview() && printHtml()) {
        <div class="fixed inset-0 z-[150] bg-pink-950/60 flex items-center justify-center p-3">
          <div class="bg-white rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
            <div class="p-4 bg-pink-50 border-b border-pink-100 flex items-center justify-between">
              <h3 class="text-lg font-black text-pink-900 flex items-center gap-2">
                <app-icon name="printer" [size]="18" class="text-pink-600" />
                Vista Previa
              </h3>
              <button type="button" class="w-9 h-9 rounded-full bg-white text-pink-800 border border-pink-200 flex items-center justify-center" aria-label="Cerrar vista previa" (click)="closePrintPreview()">
                <app-icon name="x" [size]="16" />
              </button>
            </div>
            <div class="flex-1 overflow-auto p-4 bg-pink-50/30 flex justify-center">
              <div class="bg-white shadow-xl border border-dashed border-pink-200 p-1" [innerHTML]="safePrintHtml()" style="width: 100mm; min-height: 148mm;"></div>
            </div>
            <div class="p-4 bg-white border-t border-pink-100 flex gap-3">
              <button type="button" class="flex-1 btn-coquette btn-outline-pink py-3 font-black text-sm" (click)="closePrintPreview()">Regresar</button>
              <button type="button" class="flex-1 btn-coquette btn-pink py-3 font-black text-sm" (click)="executePrint()">
                <app-icon name="printer" [size]="16" /> Imprimir
              </button>
            </div>
          </div>
        </div>
      }

      @if (shareRequest(); as request) {
        <app-message-share-dialog
          [title]="request.title"
          [recipientName]="request.recipientName"
          [message]="request.message"
          (channelSelected)="shareSelectedOrderMessage($event)"
          (closed)="shareRequest.set(null)" />
      }
    </div>
  `
})
export class OrdersComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly labelPrinter = inject(NenisLabelPrinterService);
  private readonly toast = inject(ToastService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly couponService = inject(CouponService);
  private readonly signalr = inject(SignalRService);
  private readonly push = inject(PushNotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly theme = inject(ThemeService);

  orders = signal<OrderSummaryDto[]>([]);
  orderStats = signal<OrderStatsDto | null>(null);
  unpaidDeliveredOrders = signal<OrderSummaryDto[]>([]);
  pendingPaymentReports = signal<OrderPaymentReportDto[]>([]);
  showPendingReportsPanel = signal(true);
  reviewingReportId = signal<number | null>(null);

  loading = signal(true);
  totalCount = signal(0);
  currentPage = signal(1);
  pageSize = 20;
  totalPages = signal(1);
  filtersOpen = signal(false);

  search = '';
  statusFilter = '';
  orderTypeFilter = '';
  typeFilter = '';

  // Tipo de cambio del día
  dailyExchangeRate = signal<number>(18);
  showExchangeRateModal = signal(false);
  tempExchangeRate = 18;

  // Campanita privada por pedido
  reminders = signal<Record<number, OrderReminderDto>>({});
  reminderEditFor = signal<number | null>(null);
  savingReminder = signal(false);
  reminderDraft: ReminderDraft = emptyDraft(new Date());
  readonly reminderLeadOptions = REMINDER_LEAD_OPTIONS;
  private reminderNow = signal(new Date());
  private reminderTimer?: ReturnType<typeof setInterval>;
  private reminderTicks = 0;

  // Focus desde push (?focusOrder=ID)
  highlightOrderId = signal<number | null>(null);
  private pendingFocusId: number | null = null;

  // Bolsas rápidas en tarjeta
  bagsEditFor = signal<number | null>(null);
  savingQuickBags = signal(false);

  // Drawer & Tabs
  selectedOrder = signal<OrderSummaryDto | null>(null);
  drawerOpen = signal(false);
  drawerTab = signal<OrderDrawerTab>('items');
  shareRequest = signal<MessageShareRequest | null>(null);

  // Horario acordado
  scheduleDateDraft = '';
  scheduleTimeDraft = '';
  deliveryTimeDraft = '';
  savingDeliverySchedule = signal(false);

  // Pagos
  paymentAmount = 0;
  paymentMethod = 'Efectivo';
  paymentDate = '';
  removingPaymentId = signal<number | null>(null);

  // Artículos
  newItemName = '';
  newItemQty = 1;
  newItemPrice = 0;
  isProcessingItem = signal(false);

  // Edición rápida de clienta
  showClientEdit = signal(false);
  editClientData = {
    name: '',
    phone: '',
    address: '',
    alternativeAddress: '',
    type: 'Nueva',
    deliveryInstructions: '',
    facebookProfileUrl: ''
  };

  // Lealtad
  rewards = signal<LoyaltyRewardDto[]>([]);
  redeeming = signal(false);

  // Bolsas QR en Drawer
  packages = signal<OrderPackageDto[]>([]);
  isLoadingPackages = signal(false);
  packagesToGenerate = 1;
  missingPackages = computed(() => missingPackageCount(this.selectedOrder(), this.packages().length));
  readonly bagLabel = bagLabel;

  // Fusión de pedidos (misma clienta o 2 clientas)
  mergeSearch = signal('');
  mergeCandidates = signal<OrderSummaryDto[]>([]);
  selectedMergeSource = signal<OrderSummaryDto | null>(null);
  mergeClientsTogether = signal(true);
  useSourceClientName = signal(false);
  loadingMergeCandidates = signal(false);
  mergeCandidateError = signal('');
  mergingOrders = signal(false);
  mergeCandidatePage = signal(1);
  mergeCandidateTotal = signal(0);
  readonly mergeCandidatePageSize = 8;
  mergeCandidatePageCount = computed(() => Math.max(1, Math.ceil(this.mergeCandidateTotal() / this.mergeCandidatePageSize)));
  private readonly MERGEABLE_ORDER_STATUSES = ['Pending', 'Confirmed', 'Postponed'];

  // Impresión de etiquetas
  showLabelEditor = signal(false);
  labelEditorPackage = signal<OrderPackageDto | null>(null);
  showPrintPreview = signal(false);
  printHtml = signal('');
  pendingLabelPrintJobId = signal<string | null>(null);
  safePrintHtml = computed(() => this.sanitizer.bypassSecurityTrustHtml(this.printHtml()));
  private printIframe?: HTMLIFrameElement;

  ngOnInit(): void {
    const focusId = Number(this.route.snapshot.queryParamMap.get('focusOrder'));
    if (Number.isInteger(focusId) && focusId > 0) {
      this.pendingFocusId = focusId;
    }

    this.loadOrders();
    this.loadStats();
    this.loadUnpaidDelivered();
    this.loadPendingPaymentReports();
    this.loadReminders();
    this.loadExchangeRate();
    this.initSignalR();

    this.api.getLoyaltyRewards().subscribe({
      next: r => this.rewards.set(r),
      error: () => {}
    });

    this.reminderTimer = setInterval(() => {
      this.reminderNow.set(new Date());
      if (++this.reminderTicks % 2 === 0 && !document.hidden) {
        this.loadReminders();
      }
    }, 30_000);
  }

  ngOnDestroy(): void {
    if (this.reminderTimer) clearInterval(this.reminderTimer);
    document.body.style.overflow = '';
  }

  // ── KPIs & Filtros ──

  loadStats(): void {
    this.api.getOrderStats().subscribe({
      next: stats => this.orderStats.set(stats),
      error: () => {}
    });
  }

  loadUnpaidDelivered(): void {
    this.api.getUnpaidDeliveredOrders().subscribe({
      next: list => this.unpaidDeliveredOrders.set(list ?? []),
      error: () => {}
    });
  }

  loadPendingPaymentReports(): void {
    this.api.getPendingPaymentReports().subscribe({
      next: list => this.pendingPaymentReports.set(list ?? []),
      error: () => {}
    });
  }

  getOrderTotal(): number {
    return this.orderStats()?.total ?? this.totalCount();
  }

  getPendingCount(): number {
    return this.orderStats()?.pending ?? 0;
  }

  getInRouteCount(): number {
    return this.orderStats()?.inRoute ?? 0;
  }

  getPendingAmount(): number {
    return this.orderStats()?.pendingAmount ?? 0;
  }

  getUnpaidDeliveredCount(): number {
    return this.orderStats()?.unpaidDelivered ?? this.unpaidDeliveredOrders().length;
  }

  isUnpaidDelivered(order: OrderSummaryDto): boolean {
    return order.status === 'Delivered' && (!!order.deliveredWithoutPayment || order.balanceDue > 0);
  }

  setStatusFilter(status: string): void {
    this.statusFilter = status;
    this.currentPage.set(1);
    this.loadOrders();
  }

  onSearchInput(): void {
    this.currentPage.set(1);
    this.loadOrders();
  }

  onFilterChange(): void {
    this.currentPage.set(1);
    this.loadOrders();
  }

  toggleFilters(): void {
    this.filtersOpen.update(v => !v);
  }

  loadOrders(): void {
    this.loading.set(true);
    this.api.getOrdersPaged(
      this.currentPage(),
      this.pageSize,
      this.statusFilter,
      this.search,
      this.orderTypeFilter,
      undefined,
      undefined,
      this.typeFilter
    ).subscribe({
      next: res => {
        this.orders.set(res.items);
        this.totalCount.set(res.totalCount);
        this.totalPages.set(Math.max(1, Math.ceil(res.totalCount / this.pageSize)));
        this.loading.set(false);
        setTimeout(() => this.animateList(), 40);
        if (this.pendingFocusId !== null) this.focusPendingOrder(res.items);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Error al cargar pedidos');
      }
    });
  }

  private focusPendingOrder(items: OrderSummaryDto[]): void {
    const id = this.pendingFocusId;
    if (id === null) return;
    this.pendingFocusId = null;

    if (!items.some(o => o.id === id)) {
      this.search = `#${id}`;
      this.statusFilter = '';
      this.loadOrders();
    }
    this.highlightOrderId.set(id);
    this.router.navigate([], { relativeTo: this.route, queryParams: { focusOrder: null }, queryParamsHandling: 'merge', replaceUrl: true });
    setTimeout(() => document.getElementById(`order-card-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 450);
    setTimeout(() => this.highlightOrderId.set(null), 5500);
  }

  initSignalR(): void {
    this.signalr.joinAdminGroup();
    this.signalr.exchangeRateUpdated$.subscribe(data => {
      if (data?.exchangeRate) this.dailyExchangeRate.set(data.exchangeRate);
    });
    this.signalr.deliveryUpdate$.subscribe(data => {
      this.loadOrders();
      this.loadStats();
      this.loadUnpaidDelivered();
      if (data?.changeType === 'payment_report' || data?.changeType === 'payment_confirmed' || data?.changeType === 'payment_rejected') {
        this.loadPendingPaymentReports();
      }
      if (this.selectedOrder()?.id === data?.orderId) {
        this.reloadSelectedOrder();
        this.loadPackages(data.orderId);
      }
    });
  }

  // ── Tipo de Cambio del Día ──

  loadExchangeRate(): void {
    this.api.getDailyExchangeRate().subscribe({
      next: res => {
        if (res?.exchangeRate > 0) this.dailyExchangeRate.set(res.exchangeRate);
      },
      error: () => {}
    });
  }

  openExchangeRateModal(): void {
    this.tempExchangeRate = this.dailyExchangeRate();
    this.showExchangeRateModal.set(true);
  }

  closeExchangeRateModal(): void {
    this.showExchangeRateModal.set(false);
  }

  saveExchangeRate(): void {
    const rate = Number(this.tempExchangeRate);
    if (!Number.isFinite(rate) || rate <= 0) {
      this.toast.error('Ingresa un tipo de cambio válido');
      return;
    }
    this.api.setDailyExchangeRate(rate).subscribe({
      next: res => {
        this.dailyExchangeRate.set(res.exchangeRate);
        this.showExchangeRateModal.set(false);
        this.toast.success(`Tipo de cambio actualizado a $${res.exchangeRate} MXN.`);
      },
      error: err => this.toast.error(err?.error?.message || 'No se pudo actualizar el tipo de cambio')
    });
  }

  // ── Campanita (recordatorio privado) ──

  canHaveReminder(order: OrderSummaryDto): boolean {
    return order.status !== 'Delivered' && order.status !== 'Canceled';
  }

  reminderFor(order: OrderSummaryDto): OrderReminderDto | undefined {
    return this.reminders()[order.id];
  }

  reminderStateOf(rem: OrderReminderDto): ReminderState {
    return reminderState(rem, this.reminderNow());
  }

  reminderSummaryText(rem: OrderReminderDto): string {
    return reminderSummary(rem, this.reminderNow());
  }

  reminderPreview(): string {
    return draftPreview(this.reminderDraft, this.reminderNow());
  }

  reminderBellClass(order: OrderSummaryDto): string {
    const rem = this.reminderFor(order);
    if (this.reminderEditFor() === order.id) return 'bg-amber-100 border-amber-400';
    if (!rem) return 'bg-white border-pink-100 opacity-60 hover:opacity-100 hover:border-amber-300';
    switch (this.reminderStateOf(rem)) {
      case 'sent': return 'bg-emerald-50 border-emerald-300';
      case 'due': return 'bg-rose-100 border-rose-400 animate-pulse';
      default: return 'bg-amber-50 border-amber-300';
    }
  }

  reminderBellTitle(order: OrderSummaryDto): string {
    const rem = this.reminderFor(order);
    return rem ? `Editar campanita (${this.reminderSummaryText(rem)})` : 'Programar recordatorio privado';
  }

  reminderPillClass(rem: OrderReminderDto): string {
    switch (this.reminderStateOf(rem)) {
      case 'sent': return 'bg-emerald-50 border-emerald-200 text-emerald-800';
      case 'due': return 'bg-rose-50 border-rose-300 text-rose-800';
      default: return 'bg-amber-50 border-amber-200 text-amber-900';
    }
  }

  toggleReminderEditor(order: OrderSummaryDto): void {
    if (this.reminderEditFor() === order.id) {
      this.reminderEditFor.set(null);
      return;
    }
    this.openReminderEditor(order);
  }

  openReminderEditor(order: OrderSummaryDto): void {
    const existing = this.reminderFor(order);
    this.reminderDraft = existing ? draftFromReminder(existing) : emptyDraft(new Date());
    this.reminderEditFor.set(order.id);
    setTimeout(() => document.getElementById(`rem-editor-${order.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  }

  loadReminders(): void {
    this.api.getOrderReminders().subscribe({
      next: list => {
        const map: Record<number, OrderReminderDto> = {};
        for (const r of list) map[r.orderId] = r;
        this.reminders.set(map);
      },
      error: () => {}
    });
  }

  async saveReminder(order: OrderSummaryDto): Promise<void> {
    if (this.savingReminder()) return;
    const built = buildReminderRequest(this.reminderDraft, new Date());
    if (!built.request) {
      this.toast.error(built.error ?? 'Revisa los datos del recordatorio.');
      return;
    }

    this.savingReminder.set(true);
    this.api.saveOrderReminder(order.id, built.request).subscribe({
      next: saved => {
        this.savingReminder.set(false);
        this.reminders.update(m => ({ ...m, [order.id]: saved }));
        this.reminderEditFor.set(null);
        this.toast.success(built.soundsNow ? 'Campanita guardada · sonará en un momento.' : 'Campanita guardada.');
        this.ensureAdminPush();
      },
      error: err => {
        this.savingReminder.set(false);
        this.toast.error(this.readApiError(err, 'No se pudo guardar la campanita.'));
      }
    });
  }

  removeReminder(order: OrderSummaryDto): void {
    if (this.savingReminder()) return;
    this.savingReminder.set(true);
    this.api.deleteOrderReminder(order.id).subscribe({
      next: () => {
        this.savingReminder.set(false);
        this.reminders.update(m => {
          const next = { ...m };
          delete next[order.id];
          return next;
        });
        this.reminderEditFor.set(null);
        this.toast.info('Campanita eliminada');
      },
      error: () => {
        this.savingReminder.set(false);
        this.toast.error('No se pudo quitar la campanita');
      }
    });
  }

  private async ensureAdminPush(): Promise<void> {
    try {
      const granted = await this.push.requestPermission();
      if (granted) {
        await this.push.subscribeToNotifications('admin');
      }
    } catch {
      // No bloquea el guardado de la campanita
    }
  }

  // ── Bolsas rápidas en tarjeta ──

  generateQuickBags(order: OrderSummaryDto, count: number): void {
    if (this.savingQuickBags()) return;
    this.savingQuickBags.set(true);
    this.api.setOrderPackages(order.id, count, true).subscribe({
      next: updated => {
        this.savingQuickBags.set(false);
        this.bagsEditFor.set(null);
        this.orders.update(list => list.map(o => o.id === updated.id ? updated : o));
        if (this.selectedOrder()?.id === updated.id) {
          this.selectedOrder.set(updated);
          this.loadPackages(updated.id);
        }
        this.toast.success(`${bagLabel(updated.packageCount ?? count)} con QR listas.`);
      },
      error: err => {
        this.savingQuickBags.set(false);
        this.toast.error(this.readApiError(err, 'No se pudieron generar las bolsas'));
      }
    });
  }

  markWithoutBags(order: OrderSummaryDto): void {
    if (this.savingQuickBags()) return;
    this.savingQuickBags.set(true);
    this.api.setOrderPackages(order.id, 0, true).subscribe({
      next: updated => {
        this.savingQuickBags.set(false);
        this.bagsEditFor.set(null);
        this.orders.update(list => list.map(o => o.id === updated.id ? updated : o));
        this.toast.info('Marcado como pedido sin bolsas');
      },
      error: err => {
        this.savingQuickBags.set(false);
        this.toast.error(this.readApiError(err, 'No se pudo actualizar'));
      }
    });
  }

  // ── Pagos reportados por confirmar ──

  getPendingReportsForOrder(orderId: number): OrderPaymentReportDto[] {
    return this.pendingPaymentReports().filter(r => r.orderId === orderId);
  }

  confirmPaymentReport(rep: OrderPaymentReportDto): void {
    if (this.reviewingReportId() !== null) return;
    const amountText = rep.amount.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
    if (!confirm(`¿Confirmas que ya recibiste ${amountText} por ${rep.method} para el pedido #${rep.orderId}?`)) return;

    this.reviewingReportId.set(rep.id);
    this.api.confirmPaymentReport(rep.id).subscribe({
      next: () => {
        this.reviewingReportId.set(null);
        this.toast.success('Pago confirmado y aplicado al pedido.');
        this.loadPendingPaymentReports();
        this.loadOrders();
        this.loadStats();
        this.loadUnpaidDelivered();
        if (this.selectedOrder()?.id === rep.orderId) this.reloadSelectedOrder();
      },
      error: err => {
        this.reviewingReportId.set(null);
        this.toast.error(this.readApiError(err, 'No se pudo confirmar el pago'));
      }
    });
  }

  rejectPaymentReport(rep: OrderPaymentReportDto): void {
    if (this.reviewingReportId() !== null) return;
    const reason = prompt('Motivo del rechazo (se mostrará a la clienta):', 'No se reflejó el pago en la cuenta. Por favor verifica tu comprobante.');
    if (reason === null) return;

    this.reviewingReportId.set(rep.id);
    this.api.rejectPaymentReport(rep.id, reason).subscribe({
      next: () => {
        this.reviewingReportId.set(null);
        this.toast.info('Aviso de pago rechazado');
        this.loadPendingPaymentReports();
      },
      error: err => {
        this.reviewingReportId.set(null);
        this.toast.error(this.readApiError(err, 'No se pudo rechazar el aviso'));
      }
    });
  }

  // ── Compartir mensajes (WhatsApp / Messenger / Copiar) ──

  openUnpaidShare(order: OrderSummaryDto): void {
    const link = this.getOrderPublicLink(order);
    this.shareRequest.set({
      title: 'Recordatorio de pago pendiente',
      recipientName: order.clientName,
      phone: order.clientPhone,
      message: buildPaymentReminderMessage(order.clientName, order.balanceDue, link)
    });
  }

  openPaymentConfirmedShare(order: OrderSummaryDto): void {
    const link = this.getOrderPublicLink(order);
    const paid = order.amountPaid.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
    const msg = order.balanceDue <= 0
      ? `Hola ${order.clientName}\nConfirmamos que ya recibimos tu pago de ${paid} y tu pedido #${order.orderNumber || order.id} quedó liquidado.\n\nSigue tu pedido aquí:\n${link}`
      : `Hola ${order.clientName}\nConfirmamos tu abono acumulado de ${paid} en el pedido #${order.orderNumber || order.id}. Saldo pendiente: ${order.balanceDue.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}.\n\nConsulta tu nota aquí:\n${link}`;

    this.shareRequest.set({
      title: 'Confirmación de pago',
      recipientName: order.clientName,
      phone: order.clientPhone,
      message: msg
    });
  }

  shareOrderLink(): void {
    const o = this.selectedOrder();
    if (!o) return;
    this.shareRequest.set({
      title: 'Enlace del pedido',
      recipientName: o.clientName,
      phone: o.clientPhone,
      message: buildOrderMessage({
        clientName: o.clientName,
        publicLink: this.getOrderPublicLink(o),
        scheduledDeliveryDate: o.scheduledDeliveryDate,
        expiresAt: o.expiresAt
      })
    });
  }

  getOrderPublicLink(order: OrderSummaryDto): string {
    if (order.link) return order.link.replace('/o/', '/pedido/');
    if (order.accessToken) return `${window.location.origin}/pedido/${order.accessToken}`;
    return window.location.origin;
  }

  // ── Fusión de pedidos (Misma clienta + 2 clientas / cambio de nombre FB) ──

  isOrderMergeable(order: OrderSummaryDto): boolean {
    return !order.mergedIntoOrderId
      && !order.orderConsolidationId
      && this.MERGEABLE_ORDER_STATUSES.includes(order.status);
  }

  canMergeSelectedOrder(): boolean {
    const order = this.selectedOrder();
    return !!order && this.isOrderMergeable(order);
  }

  openMergeTab(): void {
    this.drawerTab.set('merge');
    this.selectedMergeSource.set(null);
    this.mergeSearch.set('');
    this.mergeClientsTogether.set(true);
    this.useSourceClientName.set(false);
    if (this.canMergeSelectedOrder()) {
      this.searchMergeCandidates(1);
    }
  }

  searchMergeCandidates(page = 1): void {
    const target = this.selectedOrder();
    if (!target || !this.canMergeSelectedOrder()) return;

    this.loadingMergeCandidates.set(true);
    this.mergeCandidateError.set('');
    this.api.getOrderMergeCandidates(target.id, page, this.mergeCandidatePageSize, this.mergeSearch().trim()).subscribe({
      next: result => {
        this.mergeCandidates.set(result.items);
        this.mergeCandidatePage.set(result.currentPage);
        this.mergeCandidateTotal.set(result.totalCount);
        this.loadingMergeCandidates.set(false);
      },
      error: err => {
        this.loadingMergeCandidates.set(false);
        const message = this.readApiError(err, 'No se pudieron buscar pedidos disponibles');
        this.mergeCandidateError.set(message);
        this.toast.error(message);
      }
    });
  }

  selectMergeSource(order: OrderSummaryDto): void {
    this.selectedMergeSource.set(order);
    this.mergeClientsTogether.set(true);
    this.useSourceClientName.set(false);
  }

  mergeSelectedOrders(): void {
    const target = this.selectedOrder();
    const source = this.selectedMergeSource();
    if (!target || !source || !this.canMergeSelectedOrder() || this.mergingOrders()) return;

    const isCrossClient = source.clientId !== target.clientId;
    const willMergeClients = isCrossClient && this.mergeClientsTogether();
    const willUseSourceName = willMergeClients && this.useSourceClientName();

    const lines = [
      `¿Fusionar el pedido #${source.orderNumber || source.id} dentro del pedido #${target.orderNumber || target.id}?`,
      `Se moverán ${source.itemsCount} artículos y todos sus pagos registrados.`
    ];
    if (willMergeClients) {
      lines.push(
        willUseSourceName
          ? `También se unificarán las 2 fichas de clienta en una sola con el nombre «${source.clientName}», guardando «${target.clientName}» como alias.`
          : `También se unificarán las 2 fichas de clienta en una sola bajo «${target.clientName}», guardando «${source.clientName}» como alias.`
      );
    } else if (isCrossClient) {
      lines.push(`Las 2 fichas de clienta quedarán separadas y los artículos movidos conservarán la etiqueta de ${source.clientName}.`);
    }

    if (!confirm(lines.join('\n\n'))) return;

    this.mergingOrders.set(true);
    this.api.mergeOrders(target.id, {
      sourceOrderId: source.id,
      mergeClients: willMergeClients,
      useSourceClientName: willUseSourceName
    }).subscribe({
      next: mergedOrder => {
        this.mergingOrders.set(false);
        this.selectedOrder.set(mergedOrder);
        this.orders.update(orders => orders.map(o => o.id === mergedOrder.id ? mergedOrder : o));
        this.selectedMergeSource.set(null);
        this.drawerTab.set('items');
        this.toast.success(
          willMergeClients
            ? `Pedidos fusionados y clienta unificada como «${mergedOrder.clientName}».`
            : `Pedido #${source.orderNumber || source.id} fusionado en #${mergedOrder.orderNumber || mergedOrder.id}.`
        );
        this.loadOrders();
        this.loadStats();
        this.loadPackages(mergedOrder.id);
      },
      error: err => {
        this.mergingOrders.set(false);
        this.toast.error(this.readApiError(err, 'No se pudieron fusionar los pedidos'));
      }
    });
  }

  // ── Drawer & CRUD del pedido ──

  selectOrder(order: OrderSummaryDto, initialTab: OrderDrawerTab = 'items'): void {
    this.selectedOrder.set(order);
    this.syncDeliveryScheduleDraft(order);
    this.reloadSelectedOrder();
    this.loadPackages(order.id);
    this.paymentAmount = order.balanceDue > 0 ? order.balanceDue : 0;
    this.paymentDate = this.getTodayLocal();
    this.drawerOpen.set(true);
    this.resetNewItemForm();
    document.body.style.overflow = 'hidden';

    if (initialTab === 'merge') {
      this.openMergeTab();
    } else {
      this.drawerTab.set(initialTab);
    }
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
    this.showClientEdit.set(false);
    document.body.style.overflow = '';
    setTimeout(() => this.selectedOrder.set(null), 300);
  }

  private syncDeliveryScheduleDraft(order: OrderSummaryDto): void {
    if (order.scheduledDeliveryDate) {
      const dt = new Date(order.scheduledDeliveryDate);
      if (!Number.isNaN(dt.getTime())) {
        const pad = (n: number) => String(n).padStart(2, '0');
        this.scheduleDateDraft = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
        this.scheduleTimeDraft = this.hasScheduledTime(order.scheduledDeliveryDate)
          ? `${pad(dt.getHours())}:${pad(dt.getMinutes())}`
          : '';
      }
    } else {
      this.scheduleDateDraft = '';
      this.scheduleTimeDraft = '';
    }
    this.deliveryTimeDraft = order.deliveryTime ?? '';
  }

  hasScheduledTime(iso?: string | null): boolean {
    if (!iso) return false;
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return false;
    return dt.getHours() !== 0 || dt.getMinutes() !== 0;
  }

  saveDeliverySchedule(): void {
    const order = this.selectedOrder();
    if (!order || this.savingDeliverySchedule()) return;

    let scheduledIso: string | undefined;
    if (this.scheduleDateDraft) {
      if (this.scheduleTimeDraft) {
        const dt = new Date(`${this.scheduleDateDraft}T${this.scheduleTimeDraft}`);
        scheduledIso = Number.isNaN(dt.getTime()) ? undefined : dt.toISOString();
      } else {
        scheduledIso = `${this.scheduleDateDraft}T00:00:00`;
      }
    }

    this.savingDeliverySchedule.set(true);
    this.api.updateOrderDetails(order.id, {
      clientName: order.clientName,
      deliveryInstructions: order.deliveryInstructions,
      alternativeAddress: order.alternativeAddress,
      scheduledDeliveryDate: scheduledIso,
      deliveryTime: this.deliveryTimeDraft.trim() || undefined,
      isOpenDate: !scheduledIso
    }).subscribe({
      next: () => {
        this.savingDeliverySchedule.set(false);
        this.toast.success('Horario de entrega guardado.');
        this.reloadSelectedOrder();
        this.loadOrders();
      },
      error: err => {
        this.savingDeliverySchedule.set(false);
        this.toast.error(this.readApiError(err, 'No se pudo guardar el horario'));
      }
    });
  }

  resetDeliverySchedule(): void {
    const order = this.selectedOrder();
    if (!order || this.savingDeliverySchedule()) return;

    this.savingDeliverySchedule.set(true);
    this.api.updateOrderDetails(order.id, {
      clientName: order.clientName,
      deliveryInstructions: order.deliveryInstructions,
      alternativeAddress: order.alternativeAddress,
      clearScheduledDeliveryDate: true,
      deliveryTime: ''
    }).subscribe({
      next: () => {
        this.savingDeliverySchedule.set(false);
        this.toast.info('Fecha automática restablecida');
        this.reloadSelectedOrder();
        this.loadOrders();
      },
      error: () => {
        this.savingDeliverySchedule.set(false);
        this.toast.error('No se pudo restablecer la fecha');
      }
    });
  }

  canAfford(reward: LoyaltyRewardDto): boolean {
    return (this.selectedOrder()?.clientPoints ?? 0) >= reward.pointsCost;
  }

  hasAnyAffordable(): boolean {
    return this.rewards().some(r => this.canAfford(r));
  }

  redeemReward(reward: LoyaltyRewardDto): void {
    const o = this.selectedOrder();
    if (!o || o.clientId == null || this.redeeming()) return;
    if (!confirm(`¿Canjear "${reward.name}" por ${reward.pointsCost} puntos?`)) return;

    this.redeeming.set(true);
    this.api.redeemLoyaltyReward(o.clientId, o.id, reward.id).subscribe({
      next: () => {
        this.redeeming.set(false);
        this.toast.success(`Canjeado: ${reward.name}`);
        this.reloadSelectedOrder();
        this.loadOrders();
      },
      error: err => {
        this.redeeming.set(false);
        this.toast.error(this.readApiError(err, 'No se pudo canjear'));
      }
    });
  }

  goToPage(page: number): void {
    this.currentPage.set(page);
    this.loadOrders();
  }

  getStatusClass(status: string): string {
    return 'badge ' + (ORDER_STATUS_CSS[status] || 'badge-pending');
  }

  getStatusLabel(status: string): string {
    const statusEnum = OrderStatus[status as keyof typeof OrderStatus] ?? -1;
    return ORDER_STATUS_LABELS[statusEnum] || status;
  }

  getPaymentPercent(order: OrderSummaryDto): number {
    if (order.total <= 0) return 100;
    return Math.min(100, (order.amountPaid / order.total) * 100);
  }

  getMatchingItems(order: OrderSummaryDto): typeof order.items {
    if (!this.search || !order.items?.length) return [];
    const term = this.search.toLowerCase().trim();
    return order.items.filter(i => i.productName.toLowerCase().includes(term));
  }

  updateStatus(id: number, status: string): void {
    const badge = document.querySelector(`.status-badge[data-id="${id}"]`);
    if (badge) {
      gsap.to(badge, { scale: 1.25, opacity: 0.6, duration: 0.2, yoyo: true, repeat: 1 });
    }
    this.api.updateOrderStatus(id, { status }).subscribe({
      next: () => {
        this.loadOrders();
        this.loadStats();
        this.loadUnpaidDelivered();
        if (this.selectedOrder()?.id === id) this.reloadSelectedOrder();
        this.toast.success(`Estado actualizado a ${this.getStatusLabel(status)}.`);
      },
      error: () => this.toast.error('Error al actualizar estado')
    });
  }

  deleteOrder(id: number): void {
    if (!confirm('¿Estás segura de eliminar este pedido?')) return;
    this.api.deleteOrder(id).subscribe({
      next: () => {
        this.toast.success('Pedido eliminado.');
        this.loadOrders();
        this.loadStats();
      },
      error: err => this.toast.error(this.readApiError(err, 'Error al eliminar'))
    });
  }

  resetNewItemForm(): void {
    this.newItemName = '';
    this.newItemQty = 1;
    this.newItemPrice = 0;
  }

  changeOrderType(type: string): void {
    const order = this.selectedOrder();
    if (!order || order.orderType === type) return;
    this.api.updateOrderStatus(order.id, { orderType: type }).subscribe({
      next: () => {
        this.toast.success('Tipo de entrega actualizado.');
        this.reloadSelectedOrder();
        this.loadOrders();
      },
      error: () => this.toast.error('Error al actualizar tipo de entrega')
    });
  }

  updateShippingCost(value: string): void {
    const order = this.selectedOrder();
    const newCost = Number(value);
    if (!order || Number.isNaN(newCost) || newCost < 0) return;

    this.api.updateOrderDetails(order.id, {
      shippingCost: newCost,
      clientName: order.clientName,
      deliveryInstructions: order.deliveryInstructions,
      alternativeAddress: order.alternativeAddress,
      deliveryTime: order.deliveryTime ?? undefined
    }).subscribe({
      next: () => {
        this.toast.success('Costo de envío actualizado.');
        this.reloadSelectedOrder();
        this.loadOrders();
      },
      error: () => this.toast.error('Error al actualizar envío')
    });
  }

  toggleClientEdit(): void {
    if (!this.showClientEdit()) {
      const ord = this.selectedOrder();
      if (ord) {
        this.editClientData = {
          name: ord.clientName || '',
          phone: ord.clientPhone || '',
          address: ord.clientAddress || '',
          alternativeAddress: ord.alternativeAddress || '',
          deliveryInstructions: ord.deliveryInstructions || '',
          type: ord.type || 'Nueva',
          facebookProfileUrl: ord.clientFacebookProfileUrl || ''
        };
      }
    }
    this.showClientEdit.update(v => !v);
  }

  onAddressSelected(address: string): void {
    this.editClientData.address = address;
  }

  onAltAddressSelected(address: string): void {
    this.editClientData.alternativeAddress = address;
  }

  saveQuickClientEdit(): void {
    const order = this.selectedOrder();
    if (!order) return;

    const trimmedAddress = (this.editClientData.address || '').trim();
    this.api.updateOrderDetails(order.id, {
      clientName: this.editClientData.name,
      clientPhone: this.editClientData.phone,
      ...(trimmedAddress ? { clientAddress: trimmedAddress } : {}),
      alternativeAddress: this.editClientData.alternativeAddress,
      type: this.editClientData.type,
      deliveryInstructions: this.editClientData.deliveryInstructions,
      deliveryTime: order.deliveryTime ?? undefined,
      clientFacebookProfileUrl: this.editClientData.facebookProfileUrl.trim()
    }).subscribe({
      next: () => {
        this.toast.success('Datos de clienta actualizados.');
        this.showClientEdit.set(false);
        this.reloadSelectedOrder();
        this.loadOrders();
      },
      error: () => this.toast.error('Error al actualizar datos')
    });
  }

  updateOrderInstructions(): void {
    const order = this.selectedOrder();
    if (!order) return;
    this.api.updateOrderDetails(order.id, {
      clientName: order.clientName,
      deliveryInstructions: order.deliveryInstructions,
      alternativeAddress: order.alternativeAddress,
      deliveryTime: order.deliveryTime ?? undefined
    }).subscribe({
      next: () => {
        this.toast.success('Datos de entrega guardados.');
        this.loadOrders();
      },
      error: () => this.toast.error('No se pudieron guardar los cambios')
    });
  }

  addNewItem(): void {
    const order = this.selectedOrder();
    if (!order || !this.newItemName.trim() || this.newItemPrice <= 0 || this.newItemQty < 1) return;

    this.isProcessingItem.set(true);
    this.api.addOrderItem(order.id, {
      productName: this.newItemName.trim(),
      quantity: this.newItemQty,
      unitPrice: this.newItemPrice
    }).subscribe({
      next: () => {
        this.toast.success('Artículo agregado.');
        this.resetNewItemForm();
        this.reloadSelectedOrder();
        this.loadOrders();
        this.isProcessingItem.set(false);
      },
      error: () => {
        this.toast.error('Error al agregar artículo');
        this.isProcessingItem.set(false);
      }
    });
  }

  updateItemQty(itemId: number, newQty: number, name: string, price: number): void {
    const order = this.selectedOrder();
    if (!order || newQty < 1) return;

    this.isProcessingItem.set(true);
    this.api.updateOrderItem(order.id, itemId, { productName: name, quantity: newQty, unitPrice: price }).subscribe({
      next: () => {
        this.reloadSelectedOrder();
        this.loadOrders();
        this.isProcessingItem.set(false);
      },
      error: () => {
        this.toast.error('Error al actualizar cantidad');
        this.isProcessingItem.set(false);
      }
    });
  }

  removeItem(itemId: number): void {
    const order = this.selectedOrder();
    if (!order) return;

    this.isProcessingItem.set(true);
    this.api.removeOrderItem(order.id, itemId).subscribe({
      next: () => {
        this.toast.success('Artículo eliminado.');
        this.reloadSelectedOrder();
        this.loadOrders();
        this.isProcessingItem.set(false);
      },
      error: () => {
        this.toast.error('Error al eliminar artículo');
        this.isProcessingItem.set(false);
      }
    });
  }

  applyBirthdayGift(): void {
    const order = this.selectedOrder();
    if (!order) return;
    if (!confirm(`¿Aplicar descuento de $200 por cumpleaños a ${order.clientName} y generar cupón?`)) return;

    this.api.applyBirthdayDiscount(order.id).subscribe({
      next: updatedOrder => {
        this.selectedOrder.set(updatedOrder);
        this.orders.update(list => list.map(o => o.id === updatedOrder.id ? updatedOrder : o));
        this.toast.success('¡Descuento de Cumpleaños aplicado!');
        setTimeout(() => this.couponService.downloadCoupon('cupon-cumple', order.clientName), 300);
      },
      error: () => this.toast.error('Error al aplicar el descuento')
    });
  }

  reloadSelectedOrder(): void {
    const order = this.selectedOrder();
    if (!order) return;
    this.api.getOrdersPaged(1, 10, '', `#${order.id}`, '').subscribe({
      next: res => {
        const refreshed = res.items.find(o => o.id === order.id);
        if (refreshed) {
          this.selectedOrder.set(refreshed);
          this.syncDeliveryScheduleDraft(refreshed);
        }
      }
    });
  }

  addPayment(): void {
    const order = this.selectedOrder();
    if (!order || !this.paymentAmount || this.paymentAmount <= 0) return;

    let paymentDateIso: string | undefined;
    if (this.paymentDate) {
      const [y, m, d] = this.paymentDate.split('-').map(Number);
      paymentDateIso = new Date(y, m - 1, d, 12, 0, 0).toISOString();
    }

    this.api.addPayment(order.id, {
      amount: this.paymentAmount,
      method: this.paymentMethod,
      registeredBy: 'Admin',
      paymentDate: paymentDateIso
    }).subscribe({
      next: () => {
        this.toast.success('Pago registrado.');
        this.paymentAmount = 0;
        this.paymentDate = this.getTodayLocal();
        this.reloadSelectedOrder();
        this.loadOrders();
        this.loadStats();
        this.loadUnpaidDelivered();
      },
      error: () => this.toast.error('Error al registrar pago')
    });
  }

  removePayment(payment: OrderPaymentDto): void {
    const order = this.selectedOrder();
    if (!order || this.removingPaymentId() !== null) return;
    const amountText = payment.amount.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
    if (!confirm(`¿Quitar el pago de ${amountText} (${payment.method}) de este pedido? El saldo volverá a sumar este monto.`)) return;

    this.removingPaymentId.set(payment.id);
    this.api.deletePayment(order.id, payment.id).subscribe({
      next: res => {
        this.removingPaymentId.set(null);
        this.toast.success(res?.message || 'Pago quitado');
        this.reloadSelectedOrder();
        this.loadOrders();
        this.loadStats();
        this.loadUnpaidDelivered();
      },
      error: err => {
        this.removingPaymentId.set(null);
        this.toast.error(this.readApiError(err, 'No se pudo quitar este pago'));
      }
    });
  }

  copyLink(): void {
    const o = this.selectedOrder();
    if (!o) return;
    const link = this.getOrderPublicLink(o);
    navigator.clipboard.writeText(link).then(() => this.toast.success('Enlace copiado.'));
  }

  sendWaOnRoute(): void {
    const o = this.selectedOrder();
    if (!o) return;
    this.shareRequest.set({
      title: 'Aviso de pedido en camino',
      recipientName: o.clientName,
      phone: o.clientPhone,
      message: `¡Hola ${o.clientName}! Tu pedido #${o.orderNumber || o.id} ya va en camino hacia tu domicilio. Síguelo en vivo aquí:\n${this.getOrderPublicLink(o)}`
    });
  }

  sendPaymentReminder(): void {
    const o = this.selectedOrder();
    if (!o || o.balanceDue <= 0) return;
    this.shareRequest.set({
      title: 'Recordatorio de pago',
      recipientName: o.clientName,
      phone: o.clientPhone,
      message: buildPaymentReminderMessage(o.clientName, o.balanceDue, this.getOrderPublicLink(o))
    });
  }

  async shareSelectedOrderMessage(channel: MessageShareChannel): Promise<void> {
    const request = this.shareRequest();
    if (!request) return;
    this.shareRequest.set(null);

    try {
      if (channel === 'whatsapp') {
        openWhatsAppShare(request.phone, request.message);
        this.toast.info('WhatsApp quedó listo con el mensaje; revísalo y envíalo.');
        return;
      }

      if (channel === 'messenger') {
        const result = await shareMessageToMessenger(request.title, request.message);
        if (result === 'shared') this.toast.success('Mensaje compartido desde el dispositivo.');
        if (result === 'copied') this.toast.success('Mensaje copiado; pégalo en Messenger.');
        return;
      }

      await copyMessageToClipboard(request.message);
      this.toast.success(`Mensaje para ${request.recipientName} copiado.`);
    } catch {
      this.toast.error('No pudimos preparar el mensaje. Intenta copiarlo de nuevo.');
    }
  }

  uploadExcel(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.api.uploadExcel(file).subscribe({
      next: res => {
        this.toast.success(`Excel procesado: ${res.ordersCreated} pedidos creados.`);
        this.loadOrders();
        this.loadStats();
      },
      error: () => this.toast.error('Error al procesar Excel')
    });
  }

  // ── Bolsas QR & Impresión ──

  loadPackages(orderId: number): void {
    this.isLoadingPackages.set(true);
    this.api.getPackages(orderId).subscribe({
      next: pkgs => {
        this.packages.set(pkgs);
        this.isLoadingPackages.set(false);
      },
      error: () => {
        this.toast.error('Error al cargar bolsas');
        this.isLoadingPackages.set(false);
      }
    });
  }

  generatePackages(count: number): void {
    const order = this.selectedOrder();
    if (!order || count < 1) return;
    this.isLoadingPackages.set(true);
    this.api.generatePackages(order.id, { count }).subscribe({
      next: () => {
        this.loadPackages(order.id);
        this.reloadSelectedOrder();
        this.loadOrders();
        this.toast.success('Bolsas QR generadas.');
        this.packagesToGenerate = 1;
      },
      error: err => {
        this.toast.error(this.readApiError(err, 'Error al generar bolsas'));
        this.isLoadingPackages.set(false);
      }
    });
  }

  deletePackage(pkg: OrderPackageDto): void {
    const order = this.selectedOrder();
    if (!order) return;
    if (!confirm(`¿Borrar la Bolsa ${pkg.packageNumber}? Solo se pueden borrar bolsas que aún no se han escaneado en ruta.`)) return;

    this.isLoadingPackages.set(true);
    this.api.deletePackage(order.id, pkg.id).subscribe({
      next: remaining => {
        this.packages.set(remaining);
        this.isLoadingPackages.set(false);
        this.reloadSelectedOrder();
        this.loadOrders();
        this.toast.info(`Bolsa ${pkg.packageNumber} eliminada`);
      },
      error: err => {
        this.isLoadingPackages.set(false);
        this.toast.error(this.readApiError(err, 'No se pudo borrar la bolsa'));
      }
    });
  }

  readonly universalPrintPackageIds = signal<string[]>([]);
  readonly universalPrintTitle = signal('');

  openLabelEditor(pkg?: OrderPackageDto): void {
    const order = this.selectedOrder();
    const list = this.packages();
    if (!order || !list.length) {
      this.toast.error('Primero genera al menos una bolsa para imprimir su etiqueta');
      return;
    }
    if (pkg) {
      this.universalPrintPackageIds.set([pkg.id]);
      this.universalPrintTitle.set(`${order.clientName} · Bolsa ${pkg.packageNumber} de ${list.length}`);
    } else {
      this.universalPrintPackageIds.set(list.map(p => p.id));
      this.universalPrintTitle.set(`${order.clientName} · Todas las bolsas (${list.length})`);
    }
  }

  closeLabelEditor(): void {
    this.universalPrintPackageIds.set([]);
    this.universalPrintTitle.set('');
    this.showLabelEditor.set(false);
    this.labelEditorPackage.set(null);
  }

  async handleLabelPrint(request: LabelPrintRequest): Promise<void> {
    this.closeLabelEditor();
    this.pendingLabelPrintJobId.set(request.jobId);
    if (Capacitor.getPlatform() === 'android') {
      try {
        await this.labelPrinter.printHtml(request.html);
        this.markLabelPrintJob('SentToSystem', undefined, 'BluetoothDirect');
        this.toast.success('Etiqueta enviada a la impresora.');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'No se pudo conectar con la impresora.';
        this.markLabelPrintJob('Failed', message, 'BluetoothDirect');
        this.toast.error(message);
      }
      return;
    }
    this.printHtml.set(request.html);
    this.showPrintPreview.set(true);
    document.body.style.overflow = 'hidden';
  }

  closePrintPreview(): void {
    this.showPrintPreview.set(false);
    this.printHtml.set('');
    this.pendingLabelPrintJobId.set(null);
    if (!this.drawerOpen()) document.body.style.overflow = '';
  }

  executePrint(): void {
    const html = this.printHtml();
    if (!html) return;

    if (Capacitor.isNativePlatform()) {
      Printer.printHtml({ html }).then(() => {
        this.markLabelPrintJob('SentToSystem');
        this.toast.success('Impresión enviada.');
      }).catch(() => {
        this.markLabelPrintJob('Failed', 'Error al conectar con la impresora');
        this.toast.error('Error al conectar con la impresora');
      });
      return;
    }

    if (this.printIframe) document.body.removeChild(this.printIframe);
    this.printIframe = document.createElement('iframe');
    this.printIframe.style.position = 'fixed';
    this.printIframe.style.right = '0';
    this.printIframe.style.bottom = '0';
    this.printIframe.style.width = '1px';
    this.printIframe.style.height = '1px';
    this.printIframe.style.opacity = '0.01';
    document.body.appendChild(this.printIframe);

    const doc = this.printIframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        this.printIframe?.contentWindow?.focus();
        this.printIframe?.contentWindow?.print();
        this.markLabelPrintJob('SentToSystem');
      }, 250);
    }
  }

  private markLabelPrintJob(status: 'SentToSystem' | 'Failed', failureReason?: string, output?: string): void {
    const jobId = this.pendingLabelPrintJobId();
    if (!jobId) return;
    this.api.updateLabelPrintJobStatus(jobId, { status, failureReason, output }).subscribe({ error: () => {} });
  }

  private animateList(): void {
    const cards = document.querySelectorAll('.order-card-anim');
    if (cards.length > 0) {
      gsap.fromTo(cards, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.03, ease: 'power2.out', clearProps: 'transform' });
    }
  }

  private getTodayLocal(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  private readApiError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const payload: unknown = error.error;
      if (typeof payload === 'string' && payload.trim()) return payload;
      if (typeof payload === 'object' && payload !== null && 'message' in payload) {
        const message = (payload as { message?: unknown }).message;
        if (typeof message === 'string' && message.trim()) return message;
      }
    }
    return error instanceof Error && error.message ? error.message : fallback;
  }
}
