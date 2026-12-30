import { Component, OnInit, OnDestroy, signal, computed, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { SignalRService } from '../../../core/services/signalr.service';
import { ToastService } from '../../../core/services/toast.service';
import { PushNotificationService } from '../../../core/services/push-notification.service';
import { PwaInstallService } from '../../../core/services/pwa-install.service';
import { AuthService } from '../../../core/services/auth.service';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ORDER_STATUS_LABELS, PublicPayoutAccountDto, OrderPaymentReportDto } from '../../../core/models';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../../shared/components/app-icon/app-icon.registry';
import { environment } from '../../../../environments/environment';
import confetti from 'canvas-confetti';
import gsap from 'gsap';

const API_BASE = environment.apiUrl.replace(/\/api\/?$/, '');
const HEART_CONFETTI_PATH = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';

@Component({
  selector: 'app-order-view',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AppIconComponent],
  template: `
    <div class="ov-page relative min-h-[100dvh] min-w-0 overflow-x-clip">

      <!-- Ambient Decorative Vector Layers -->
      <div class="fixed inset-0 pointer-events-none z-0" aria-hidden="true">
        <div class="hidden sm:block absolute inset-0 text-pink-300/35">
          <app-icon name="sparkles" [size]="34" class="absolute top-[10%] left-[6%] animate-pulse-slow" />
          <app-icon name="flower" [size]="42" class="absolute top-[40%] right-[10%] opacity-60" />
          <app-icon name="gift" [size]="34" class="absolute top-[74%] left-[14%] animate-float" />
        </div>
        <div class="hidden sm:block absolute inset-0 text-rose-300/40">
          <app-icon name="heart" [size]="28" [filled]="true" class="absolute top-[20%] right-[16%] animate-float-delayed" />
          <app-icon name="sparkles" [size]="38" class="absolute top-[60%] left-[8%]" />
          <app-icon name="flower" [size]="28" class="absolute top-[84%] right-[20%] animate-bounce-subtle" />
        </div>
      </div>

      <!-- Unboxing Overlay (Z-40) -->
      @if (order() && !isUnboxed()) {
        <div id="unboxing-overlay"
             class="fixed inset-0 z-40 bg-pink-100/95 backdrop-blur-xl flex flex-col justify-center items-center overflow-hidden px-6">

            <div id="unboxing-gift-container" class="text-center cursor-pointer relative flex flex-col items-center" (click)="openBox()">
              <!-- Glow Aura -->
              <div id="gift-glow" class="absolute inset-0 bg-pink-400/20 blur-[60px] rounded-full scale-150 opacity-0"></div>

              <div id="gift-emoji" class="relative z-10 mb-8 flex h-32 w-32 items-center justify-center rounded-[2.5rem] border-4 border-white bg-gradient-to-br from-pink-500 via-rose-500 to-fuchsia-500 text-white shadow-[0_20px_50px_rgba(236,72,153,0.4)]">
                <app-icon name="gift" [size]="64" />
              </div>

              <div id="gift-text-container">
                <h2 class="ov-heading text-3xl font-black text-pink-700 px-4 mb-3">¡Tienes un envío de {{ order()?.businessName || "Neni's App" }}!</h2>
                <p class="inline-flex items-center gap-2 text-pink-600 font-bold bg-white/80 px-5 py-2.5 rounded-full shadow-sm border border-pink-200">
                  <app-icon name="sparkles" [size]="16" />
                  <span>Toca el regalito para abrir</span>
                </p>
              </div>
            </div>

            <!-- Floating decorative icons in unboxing -->
            <app-icon name="party" [size]="42" class="absolute bottom-10 left-10 text-pink-400/40 animate-float" />
            <app-icon name="sparkles" [size]="36" class="absolute top-20 right-10 text-rose-400/40 animate-float-delayed" />
            <app-icon name="flower" [size]="42" class="absolute bottom-20 right-20 text-pink-400/40 animate-float" />
        </div>
      }

      <!-- Main Content (Z-10 relative) -->
      <div class="relative z-10 max-w-md mx-auto">

        @if (loading()) {
          <div class="flex flex-col items-center justify-center min-h-[60vh] animate-fade-in">
            <div class="w-12 h-12 border-4 border-pink-200 border-t-pink-500 rounded-full animate-spin mb-4"></div>
            <p class="text-pink-700 font-bold animate-pulse">Cargando tu pedido...</p>
          </div>
        }

        @if (expired()) {
          <div class="ov-card flex flex-col items-center justify-center min-h-[55vh] text-center p-8 animate-fade-in">
            <span class="icon-tile icon-tile-lg icon-tile-amber mb-4">
              <app-icon name="clock" [size]="28" />
            </span>
            <h2 class="ov-heading text-2xl font-black text-pink-900 mb-2">Enlace expirado</h2>
            <p class="text-pink-700/85 text-sm px-2 mb-6 leading-relaxed">
              Este enlace ya no está disponible de forma pública. Si ya tienes cuenta en Neni's App, entra a Mis Compras para consultar tu historial.
            </p>
            <a routerLink="/mis-compras"
               class="inline-flex items-center justify-center gap-2 min-h-12 px-6 py-3 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 text-white font-black text-sm shadow-lg">
              <app-icon name="shopping-bag" [size]="16" />
              <span>Ver todas mis compras en Neni's App</span>
            </a>
          </div>
        }

        @if (notFound()) {
          <div class="ov-card flex flex-col items-center justify-center min-h-[55vh] text-center p-8 animate-fade-in">
            <span class="icon-tile icon-tile-lg mb-4">
              <app-icon name="search" [size]="28" />
            </span>
            <h2 class="ov-heading text-2xl font-black text-pink-900 mb-2">Pedido no encontrado</h2>
            <p class="text-pink-700/85 text-sm px-4">Verifica que el enlace sea correcto o solicita uno nuevo a tu vendedora.</p>
          </div>
        }

        @if (order(); as o) {

          <!-- Header -->
          <div id="view-header" class="text-center mb-6 animate-slide-down relative">
            <!-- Store Identity Pill -->
            <div class="inline-flex items-center gap-2.5 bg-white/92 backdrop-blur-md border border-pink-200/80 rounded-full pl-2 pr-4 py-1.5 shadow-sm mb-4">
              @if (o.businessLogoUrl) {
                <img [src]="resolveImageUrl(o.businessLogoUrl)" [alt]="storeName()" class="w-8 h-8 rounded-full object-cover border border-pink-100" />
              } @else {
                <div class="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-rose-500 text-white font-black text-sm flex items-center justify-center">
                  {{ storeName().charAt(0).toUpperCase() }}
                </div>
              }
              <div class="text-left leading-tight">
                <span class="block text-xs font-black text-pink-950">{{ storeName() }}</span>
                <span class="inline-flex items-center gap-1 text-[10px] font-bold text-pink-600">
                  <span>Pedido #{{ o.orderId || '' }} ·</span>
                  <app-icon [name]="orderStatusIcon(o.status)" [size]="11" />
                  <span>{{ orderStatusBadge(o.status) }}</span>
                </span>
              </div>
            </div>

            <h1 class="ov-heading inline-flex items-center justify-center gap-2 text-2xl sm:text-3xl font-black text-pink-700 tracking-tight">
              <span>{{ greeting() }}, {{ o.clientName }}!</span>
              <app-icon name="heart" [size]="22" [filled]="true" class="text-pink-500" />
            </h1>
            <p class="text-pink-800/80 font-semibold text-sm mt-1">
              @if (o.status === 'Delivered') {
                ¡Esperamos que te encante tu pedido!
              } @else if (o.status === 'NotDelivered') {
                Hubo un pequeño inconveniente con tu entrega.
              } @else {
                Aquí tienes el resumen, pagos y seguimiento de tu compra.
              }
            </p>

            @if (o.scheduledDeliveryDate || o.deliveryTime) {
              <div class="mt-4 bg-white/88 backdrop-blur-sm border border-pink-200 rounded-2xl px-4 py-3 inline-block animate-fade-in-up shadow-sm">
                <p class="inline-flex items-center justify-center gap-1.5 text-[10px] font-black text-pink-500 uppercase tracking-[0.18em] mb-1">
                  <app-icon name="calendar" [size]="12" />
                  <span>Entrega Programada</span>
                </p>
                @if (o.scheduledDeliveryDate) {
                  <p class="text-base font-black text-pink-950 capitalize">{{ o.scheduledDeliveryDate | date:"EEEE d 'de' MMMM" }}</p>
                }
                @if (o.deliveryTime) {
                  <p class="inline-flex items-center justify-center gap-1 text-xs font-bold text-rose-600 mt-0.5">
                    <app-icon name="clock" [size]="13" />
                    <span>Horario: {{ o.deliveryTime }}</span>
                  </p>
                }
              </div>
            }

            <!-- Puntos + Quick Notification Trigger -->
            <div class="mt-3 flex flex-wrap items-center justify-center gap-2 animate-fade-in-up">
              <div class="inline-flex items-center gap-1.5 bg-gradient-to-r from-violet-100 to-pink-100 px-4 py-1.5 rounded-full border border-pink-200 shadow-sm" title="Puntos acumulados en esta tienda">
                <app-icon name="gem" [size]="15" class="text-violet-600" />
                <span class="text-xs font-black text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-pink-600 uppercase tracking-wider">{{ regiPuntos() }} Puntos</span>
              </div>

              @if (pushState() === 'prompt' || pushState() === 'ios-needs-pwa') {
                <button type="button" (click)="scrollToSection('notifications-card')"
                        class="inline-flex min-h-11 items-center gap-1.5 bg-white/92 hover:bg-white text-pink-700 px-4 py-1.5 rounded-full border border-pink-300 text-xs font-black shadow-sm transition active:scale-95">
                  <app-icon name="bell" [size]="14" />
                  <span>Activar avisos</span>
                </button>
              } @else if (pushState() === 'active') {
                <span class="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-3.5 py-1.5 rounded-full border border-emerald-200 text-xs font-black">
                  <app-icon name="bell" [size]="14" />
                  <span>Avisos activos</span>
                </span>
              }
            </div>
          </div>

          <!-- Live Payment Validation Banners -->
          @if (pendingPaymentReport(); as pr) {
            <div class="mb-4 rounded-3xl border-2 border-amber-300 bg-amber-50/95 p-4 shadow-sm animate-fade-in">
              <div class="flex items-start gap-3">
                <span class="icon-tile icon-tile-sm icon-tile-amber">
                  <app-icon name="clock" [size]="18" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-black uppercase tracking-wider text-amber-800">Pago reportado en validación</p>
                  <p class="text-sm font-bold text-amber-950 mt-0.5">
                    Reportaste {{ pr.amount | currency:'MXN':'symbol-narrow' }} ({{ pr.method }})
                  </p>
                  <p class="text-xs text-amber-800/90 mt-1">
                    En cuanto {{ storeName() }} confirme de recibido, tu saldo se actualizará aquí y te avisaremos.
                  </p>
                </div>
              </div>
            </div>
          } @else if (rejectedPaymentReport(); as rr) {
            <div class="mb-4 rounded-3xl border-2 border-rose-300 bg-rose-50/95 p-4 shadow-sm animate-fade-in">
              <div class="flex items-start gap-3">
                <span class="icon-tile icon-tile-sm icon-tile-rose">
                  <app-icon name="alert-triangle" [size]="18" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-black uppercase tracking-wider text-rose-800">No pudimos validar tu último comprobante</p>
                  @if (rr.rejectionReason) {
                    <p class="text-sm font-bold text-rose-950 mt-0.5">"{{ rr.rejectionReason }}"</p>
                  }
                  <button type="button" (click)="openReportPaymentFlow()"
                          class="mt-2 inline-flex items-center gap-1.5 min-h-11 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-black">
                    <span>Volver a reportar pago</span>
                    <app-icon name="arrow-right" [size]="14" />
                  </button>
                </div>
              </div>
            </div>
          } @else if (o.balanceDue <= 0 && (o.amountPaid > 0 || totalAbonado() > 0)) {
            <div class="mb-4 rounded-3xl border-2 border-emerald-200 bg-emerald-50/95 px-4 py-3 shadow-sm flex items-center gap-3 animate-fade-in">
              <span class="icon-tile icon-tile-sm icon-tile-emerald">
                <app-icon name="check-circle" [size]="18" />
              </span>
              <div>
                <p class="text-sm font-black text-emerald-800">¡Pedido liquidado! Gracias por tu compra.</p>
                <p class="text-xs text-emerald-700/85">Total pagado: {{ (o.amountPaid || totalAbonado()) | currency:'MXN':'symbol-narrow' }}</p>
              </div>
            </div>
          }

          <!-- Smart Dashboard Top Bar (Sticky) -->
          <div id="balance-summary" class="sticky top-2 z-30 px-1 -mx-1 mb-5" [style.opacity]="isUnboxed() ? 1 : 0">
            <div class="bg-white/95 backdrop-blur-2xl rounded-3xl p-3 shadow-md border border-pink-100 flex items-center justify-between gap-2">
              <div class="flex items-center gap-3">
                <span class="icon-tile icon-tile-sm" [class.icon-tile-emerald]="o.balanceDue <= 0">
                  <app-icon [name]="o.balanceDue > 0 ? 'wallet' : 'check-circle'" [size]="19" />
                </span>
                <div>
                  <p class="text-[9px] text-pink-500 font-black uppercase tracking-widest leading-none mb-1">{{ o.balanceDue > 0 ? 'Saldo pendiente' : 'Pedido pagado' }}</p>
                  <p class="ov-heading text-xl font-black text-pink-900 leading-none">{{ o.balanceDue | currency:'MXN':'symbol-narrow' }}</p>
                </div>
              </div>
              @if (activeTab() !== 'payment' && (o.balanceDue > 0)) {
                <button type="button" (click)="activeTab.set('payment')" class="inline-flex items-center gap-1.5 min-h-11 bg-gradient-to-r from-pink-500 to-rose-500 text-white text-xs font-black px-4 py-2 rounded-xl shadow-lg active:scale-95 transition">
                  <app-icon name="credit-card" [size]="14" />
                  <span>Pagar</span>
                </button>
              }
            </div>
          </div>

          <!-- Quick Action Tabs -->
          <div id="nav-tabs" class="flex p-1.5 bg-white/75 backdrop-blur-xl rounded-[1.8rem] mb-6 border border-white shadow-sm sticky top-24 z-20" [style.opacity]="isUnboxed() ? 1 : 0">
            <button type="button" class="flex-1 flex flex-col items-center justify-center gap-1 min-h-14 py-2 rounded-2xl transition"
                    [ngClass]="activeTab() === 'details' ? 'bg-white text-pink-600 shadow-sm' : 'text-pink-400'"
                    (click)="activeTab.set('details')">
              <app-icon name="shopping-bag" [size]="19" />
              <span class="text-[10px] font-black uppercase tracking-widest">Pedido</span>
            </button>
            <button type="button" class="flex-1 flex flex-col items-center justify-center gap-1 min-h-14 py-2 rounded-2xl transition"
                    [ngClass]="activeTab() === 'payment' ? 'bg-white text-pink-600 shadow-sm' : 'text-pink-400'"
                    (click)="activeTab.set('payment')">
              <app-icon name="wallet" [size]="19" />
              <span class="text-[10px] font-black uppercase tracking-widest">Pago</span>
            </button>
            <button type="button" class="flex-1 flex flex-col items-center justify-center gap-1 min-h-14 py-2 rounded-2xl transition"
                    [ngClass]="activeTab() === 'status' ? 'bg-white text-pink-600 shadow-sm' : 'text-pink-400'"
                    (click)="activeTab.set('status')">
              <app-icon name="truck" [size]="19" />
              <span class="text-[10px] font-black uppercase tracking-widest">Estado</span>
            </button>
          </div>

          @if (activeTab() === 'status') {
            <!-- ════════════ TAB: ESTADO ════════════ -->
            <div class="animate-fade-in-up space-y-6">

              <!-- Map View (Only if InRoute) -->
              @if ((o.status === 'InRoute' || o.status === 'InTransit') && o.deliveriesAhead === 0 && (o.clientLatitude || clientCoords()?.lat)) {
                <div class="rounded-[2.5rem] overflow-hidden border-4 border-white shadow-2xl relative h-[420px] bg-gray-100 group">
                  <div id="client-live-map" class="absolute inset-0 z-0"></div>
                  <div class="absolute top-4 inset-x-4 z-10 flex flex-col gap-2">
                    <div class="inline-flex items-center justify-center gap-2 bg-blue-600/90 backdrop-blur-md text-white px-5 py-3 rounded-full font-black text-[10px] text-center shadow-xl border border-white/20 animate-bounce-subtle tracking-[0.18em]">
                      <app-icon name="truck" [size]="14" />
                      <span>¡TU PAQUETE ESTÁ LLEGANDO!</span>
                    </div>
                    <div class="bg-white/95 backdrop-blur-lg rounded-2xl p-3 shadow-xl border border-pink-50 flex items-center justify-between">
                      <div class="flex items-center gap-2.5">
                        <app-icon name="clock" [size]="20" class="text-pink-600 animate-pulse" />
                        <span class="ov-heading text-lg font-black text-pink-950">Llega en {{ etaText() || '...' }}</span>
                      </div>
                      <div class="flex gap-1.5">
                        <button type="button" (click)="mapZoom(1)" aria-label="Acercar mapa" class="w-11 h-11 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center shadow-sm">
                          <app-icon name="plus" [size]="16" />
                        </button>
                        <button type="button" (click)="mapZoom(-1)" aria-label="Alejar mapa" class="w-11 h-11 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center shadow-sm">
                          <app-icon name="minus" [size]="16" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              }

              <!-- Queue Info -->
              @if ((o.status === 'InRoute' || o.status === 'InTransit') && o.queuePosition) {
                <div id="queue-info" class="bg-blue-50/85 rounded-[2rem] p-6 border border-blue-100 text-center shadow-inner">
                  <div class="ov-heading text-5xl font-black text-blue-500 mb-2">{{ o.deliveriesAhead }}</div>
                  <p class="text-[10px] font-black uppercase text-blue-500 tracking-[0.2em] mb-4">Entregas antes que la tuya</p>
                  <div class="flex justify-center gap-2 mb-4 h-10 items-center">
                    @for (i of getQueueDots(o); track $index) {
                      <div class="rounded-full transition-all duration-500"
                           [ngClass]="{
                             'w-4 h-4 bg-emerald-400': i.done,
                             'w-5 h-5 bg-blue-500 animate-pulse': i.current,
                             'w-10 h-10 bg-pink-500 border-4 border-white shadow-lg flex items-center justify-center text-white': i.you,
                             'w-3 h-3 bg-gray-200': !i.done && !i.current && !i.you
                           }">
                        @if (i.you) {
                          <app-icon name="heart" [size]="15" [filled]="true" />
                        }
                      </div>
                    }
                  </div>
                  <p class="inline-flex items-center justify-center gap-1.5 text-xs text-blue-800/75 font-bold">
                    <app-icon name="map-pin" [size]="13" />
                    <span>Eres la parada #{{ o.queuePosition }} de hoy</span>
                  </p>
                </div>
              }

              <!-- Main Status Text -->
              <div class="p-5 rounded-[2rem] bg-gradient-to-br from-pink-50 to-white border border-pink-200/70 border-dashed text-center">
                <p class="text-sm font-bold text-pink-900 leading-relaxed">{{ getStatusDetailMessage(o.status, o.deliveriesAhead || 0) }}</p>
              </div>

              <!-- Tracking Timeline -->
              <div id="tracking-timeline" class="ov-card p-7">
                <h3 class="text-xs font-black text-pink-500 uppercase tracking-[0.25em] mb-7 text-center">Historial del Pedido</h3>
                <div class="space-y-6">
                  @for (step of timelineSteps(); track $index) {
                    <div class="flex gap-5 relative" [class.opacity-40]="!step.done && !step.active">
                      <div class="flex flex-col items-center w-12">
                        <div class="w-12 h-12 rounded-[1.1rem] flex items-center justify-center bg-white border-2 transition-all duration-500 shadow-sm"
                             [ngClass]="{
                               'border-pink-300 bg-pink-50 text-pink-600': step.done,
                               'border-pink-600 bg-pink-50 text-pink-700 scale-110 shadow-lg shadow-pink-100': step.active,
                               'border-gray-100 text-pink-300': !step.done && !step.active
                             }">
                          <app-icon [name]="step.icon" [size]="20" />
                        </div>
                        @if (!$last) {
                          <div class="w-1 flex-grow bg-gray-100 rounded-full my-2" [class.bg-pink-300]="step.done"></div>
                        }
                      </div>
                      <div class="flex-1 pt-1.5">
                        <p class="font-black text-sm mb-1" [class.text-pink-600]="step.active">{{ step.label }}</p>
                        <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{{ step.date ? (step.date | date:'MMM d, h:mm a') : 'Pendiente' }}</p>
                      </div>
                    </div>
                  }
                </div>
              </div>

              <!-- ═══════════ EVIDENCIA DE ENTREGA ═══════════ -->
              @if (o.status === 'Delivered') {
                <div id="delivery-evidence" class="animate-fade-in-up space-y-4">
                  <div class="flex flex-col items-center bg-gradient-to-br from-emerald-50 via-white to-pink-50 rounded-[2.2rem] p-6 border-2 border-emerald-200 shadow-sm text-center">
                    <span class="icon-tile icon-tile-lg icon-tile-emerald mb-3">
                      <app-icon name="party" [size]="28" />
                    </span>
                    <h3 class="ov-heading text-xl font-black text-emerald-700">¡Tu pedido fue entregado!</h3>
                    @if (o.deliveredAt) {
                      <p class="text-xs text-emerald-600/85 font-semibold mt-1">
                        Entregado el {{ o.deliveredAt | date:"EEEE d 'de' MMMM 'a las' h:mm a" }}
                      </p>
                    }
                  </div>

                  <!-- Fotos de evidencia -->
                  @if (o.evidenceUrls && o.evidenceUrls.length > 0) {
                    <div class="ov-card p-6">
                      <h4 class="text-[10px] font-black text-pink-500 uppercase tracking-[0.2em] mb-3 flex items-center gap-2">
                        <app-icon name="camera" [size]="14" />
                        <span>Fotos de la entrega</span>
                        <span class="bg-pink-100 text-pink-600 px-2 py-0.5 rounded-full text-[9px]">{{ o.evidenceUrls.length }}</span>
                      </h4>
                      <div class="grid grid-cols-3 gap-2">
                        @for (url of o.evidenceUrls; track url) {
                          <button type="button" (click)="evidenceLightbox.set(url)" class="aspect-square rounded-2xl overflow-hidden border-2 border-pink-100 active:scale-95 transition-transform">
                            <img [src]="resolveImageUrl(url)" alt="Foto de entrega" class="w-full h-full object-cover">
                          </button>
                        }
                      </div>
                    </div>
                  } @else {
                    <div class="bg-white/75 rounded-2xl p-4 border border-dashed border-pink-200 text-center">
                      <p class="inline-flex items-center justify-center gap-1.5 text-xs text-pink-500 font-semibold">
                        <app-icon name="camera" [size]="14" />
                        <span>No se capturaron fotos en la entrega</span>
                      </p>
                    </div>
                  }

                  <!-- Firma de quien recibió -->
                  @if (o.signatureSvg) {
                    <div class="ov-card p-6">
                      <h4 class="inline-flex items-center gap-1.5 text-[10px] font-black text-pink-500 uppercase tracking-[0.2em] mb-3">
                        <app-icon name="pen-tool" [size]="14" />
                        <span>Firma de quien recibió</span>
                      </h4>
                      <div class="bg-pink-50/50 rounded-2xl p-3 border border-pink-100" [innerHTML]="sanitizeSvg(o.signatureSvg)"></div>
                      <div class="flex items-center justify-between mt-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                        <span class="inline-flex items-center gap-1">
                          <app-icon name="user" [size]="12" />
                          <span>{{ o.signedByName || 'Sin nombre' }}</span>
                        </span>
                        @if (o.signedAt) { <span>{{ o.signedAt | date:'d MMM, h:mm a' }}</span> }
                      </div>
                    </div>
                  } @else {
                    <div class="bg-white/75 rounded-2xl p-4 border border-dashed border-pink-200 text-center">
                      <p class="inline-flex items-center justify-center gap-1.5 text-xs text-pink-500 font-semibold">
                        <app-icon name="pen-tool" [size]="14" />
                        <span>No se capturó firma en la entrega</span>
                      </p>
                    </div>
                  }

                  <!-- Calificación de entrega -->
                  <div class="ov-card p-6">
                    @if (o.rating; as rt) {
                      <div class="text-center">
                        <p class="inline-flex items-center justify-center gap-1.5 text-[10px] font-black text-pink-500 uppercase tracking-[0.2em] mb-2">
                          <app-icon name="star" [size]="13" [filled]="true" class="text-amber-400" />
                          <span>Tu calificación</span>
                        </p>
                        <div class="flex justify-center gap-1 mb-2">
                          @for (s of [1, 2, 3, 4, 5]; track s) {
                            <app-icon name="star" [size]="20" [filled]="s <= (rt.stars || 5)"
                                      [class]="s <= (rt.stars || 5) ? 'text-amber-400' : 'text-pink-200'" />
                          }
                        </div>
                        @if (rt.reasons?.length) {
                          <div class="flex flex-wrap justify-center gap-1.5 my-2">
                            @for (r of rt.reasons; track r) {
                              <span class="px-2.5 py-1 rounded-full bg-pink-50 text-pink-700 text-xs font-bold border border-pink-200">{{ r }}</span>
                            }
                          </div>
                        }
                        @if (rt.comment) {
                          <p class="text-xs text-pink-900/80 italic mt-1">"{{ rt.comment }}"</p>
                        }
                        <p class="text-[11px] font-bold text-emerald-700 mt-2">¡Gracias por calificar a {{ storeName() }}!</p>
                      </div>
                    } @else {
                      <h4 class="text-center text-sm font-black text-pink-950 mb-1">¿Qué tal estuvo tu entrega?</h4>
                      <p class="text-center text-xs text-pink-700/80 mb-3">Tu opinión ayuda muchísimo a {{ storeName() }}</p>

                      <div class="flex justify-center gap-2 mb-4">
                        @for (s of [1, 2, 3, 4, 5]; track s) {
                          <button type="button" (click)="ratingStars.set(s)"
                                  class="w-11 h-11 rounded-2xl flex items-center justify-center transition active:scale-90 border"
                                  [ngClass]="ratingStars() >= s ? 'bg-amber-50 border-amber-300 text-amber-400 scale-105' : 'bg-pink-50/40 border-pink-100 text-pink-300'"
                                  [attr.aria-label]="s + ' estrellas'">
                            <app-icon name="star" [size]="22" [filled]="ratingStars() >= s" />
                          </button>
                        }
                      </div>

                      <div class="flex flex-wrap justify-center gap-1.5 mb-3">
                        @for (chip of ratingReasonOptions; track chip.value) {
                          <button type="button" (click)="toggleRatingReason(chip.value)"
                                  class="inline-flex items-center gap-1.5 min-h-11 px-3.5 py-1.5 rounded-full text-xs font-bold border transition"
                                  [ngClass]="ratingReasons().includes(chip.value) ? 'bg-pink-500 text-white border-pink-500' : 'bg-white text-pink-800 border-pink-200'">
                            <app-icon [name]="chip.icon" [size]="14" />
                            <span>{{ chip.value }}</span>
                          </button>
                        }
                      </div>

                      <textarea [(ngModel)]="ratingComment" rows="2" maxlength="500" style="font-size:16px"
                                placeholder="Cuéntanos algo opcional..."
                                class="w-full rounded-2xl border border-pink-200 bg-pink-50/40 p-3 text-base focus:outline-none focus:border-pink-400 mb-3"></textarea>

                      <button type="button" [disabled]="submittingRating() || ratingStars() === 0"
                              (click)="submitRating()"
                              class="inline-flex items-center justify-center gap-2 w-full min-h-12 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 text-white font-black text-xs uppercase tracking-wider shadow-md disabled:opacity-50">
                        <app-icon name="sparkles" [size]="15" />
                        <span>{{ submittingRating() ? 'Enviando...' : 'Enviar calificación' }}</span>
                      </button>
                    }
                  </div>
                </div>
              }

              <!-- ═══════════ PEDIDO NO ENTREGADO ═══════════ -->
              @if (o.status === 'NotDelivered') {
                <div id="delivery-failed" class="animate-fade-in-up space-y-4">
                  <div class="flex flex-col items-center bg-gradient-to-br from-rose-50 via-white to-pink-50 rounded-[2.2rem] p-6 border-2 border-rose-200 shadow-sm text-center">
                    <span class="icon-tile icon-tile-lg icon-tile-rose mb-3">
                      <app-icon name="alert-circle" [size]="28" />
                    </span>
                    <h3 class="ov-heading text-xl font-black text-rose-700">No se pudo entregar tu pedido</h3>
                    <p class="text-xs text-rose-600/85 font-semibold mt-2">No te preocupes, vamos a solucionarlo.</p>
                  </div>

                  <!-- Motivo del repartidor -->
                  <div class="ov-card p-6 border-rose-100">
                    <h4 class="text-[10px] font-black text-rose-500 uppercase tracking-[0.2em] mb-3">¿Por qué no se entregó?</h4>
                    <div class="bg-rose-50/70 border-l-4 border-rose-400 rounded-xl p-4">
                      <p class="text-sm text-rose-900 font-medium leading-relaxed italic">
                        "{{ o.failureReason || 'El repartidor no dejó un motivo específico. Contáctanos para saber más.' }}"
                      </p>
                    </div>
                    @if (o.deliveredAt) {
                      <p class="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-3">
                        Intento: {{ o.deliveredAt | date:"EEEE d 'de' MMMM 'a las' h:mm a" }}
                      </p>
                    }
                  </div>

                  <!-- Foto de no-entrega si existe -->
                  @if (o.nonDeliveryEvidenceUrls && o.nonDeliveryEvidenceUrls.length > 0) {
                    <div class="ov-card p-6 border-rose-100">
                      <h4 class="inline-flex items-center gap-1.5 text-[10px] font-black text-rose-500 uppercase tracking-[0.2em] mb-3">
                        <app-icon name="camera" [size]="14" />
                        <span>Evidencia del intento</span>
                      </h4>
                      <div class="grid grid-cols-3 gap-2">
                        @for (url of o.nonDeliveryEvidenceUrls; track url) {
                          <button type="button" (click)="evidenceLightbox.set(url)" class="aspect-square rounded-2xl overflow-hidden border-2 border-rose-100 active:scale-95 transition-transform">
                            <img [src]="resolveImageUrl(url)" alt="Foto del intento" class="w-full h-full object-cover">
                          </button>
                        }
                      </div>
                    </div>
                  }

                  <p class="text-center text-xs text-rose-600/85 font-semibold px-2">
                    Te ayudamos a reagendar la entrega lo antes posible.
                  </p>
                </div>
              }
            </div>
          }

          @if (activeTab() === 'payment') {
            <!-- ════════════ TAB: PAGAR ════════════ -->
            <div class="animate-fade-in-up space-y-6">

              <!-- Financial Summary -->
              <div class="ov-card p-5">
                <div class="grid grid-cols-3 gap-2 text-center">
                  <div class="rounded-2xl bg-pink-50/70 p-3">
                    <span class="block text-[10px] font-black uppercase tracking-wider text-pink-500">Total</span>
                    <span class="block text-sm font-black text-pink-950 mt-0.5">{{ o.total | currency:'MXN':'symbol-narrow' }}</span>
                  </div>
                  <div class="rounded-2xl bg-emerald-50/75 p-3">
                    <span class="block text-[10px] font-black uppercase tracking-wider text-emerald-600">Abonado</span>
                    <span class="block text-sm font-black text-emerald-800 mt-0.5">{{ (o.amountPaid || totalAbonado()) | currency:'MXN':'symbol-narrow' }}</span>
                  </div>
                  <div class="rounded-2xl bg-rose-50/90 p-3 border border-pink-200">
                    <span class="block text-[10px] font-black uppercase tracking-wider text-rose-600">Restante</span>
                    <span class="block text-base font-black text-pink-600 mt-0.5">{{ o.balanceDue | currency:'MXN':'symbol-narrow' }}</span>
                  </div>
                </div>
              </div>

              <!-- Payment Methods -->
              <div id="payment-methods" class="relative z-10">
                <h3 class="ov-heading flex items-center justify-center gap-2 text-pink-900 font-black text-lg mb-1">
                  <app-icon name="wallet" [size]="20" class="text-pink-600" />
                  <span>Formas de Pago</span>
                </h3>
                <p class="text-center text-xs text-pink-700/75 font-semibold mb-4">Elige cómo quieres pagar tu saldo restante</p>

                <!-- Custom Tabs -->
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-1.5 bg-white/75 backdrop-blur-md rounded-2xl mb-4 border border-white shadow-sm">
                  <button type="button" class="inline-flex items-center justify-center gap-1.5 min-h-11 px-2 py-2 text-xs font-bold rounded-xl transition-all"
                          [attr.aria-pressed]="paymentTab() === 'cash'"
                          [ngClass]="paymentTab() === 'cash' ? 'bg-pink-600 text-white shadow-sm' : 'text-pink-600 hover:bg-pink-50'"
                          (click)="setPaymentTab('cash')">
                    <app-icon name="banknote" [size]="15" />
                    <span>Efectivo</span>
                  </button>
                  <button type="button" class="inline-flex items-center justify-center gap-1.5 min-h-11 px-2 py-2 text-xs font-bold rounded-xl transition-all"
                          [attr.aria-pressed]="paymentTab() === 'transfer'"
                          [ngClass]="paymentTab() === 'transfer' ? 'bg-pink-600 text-white shadow-sm' : 'text-pink-600 hover:bg-pink-50'"
                          (click)="setPaymentTab('transfer')">
                    <app-icon name="landmark" [size]="15" />
                    <span>Transferir</span>
                  </button>
                  @if (o.mercadoPagoPublicKey) {
                    <button type="button" class="inline-flex items-center justify-center gap-1.5 min-h-11 px-2 py-2 text-xs font-bold rounded-xl transition-all"
                            [attr.aria-pressed]="paymentTab() === 'card'"
                            [ngClass]="paymentTab() === 'card' ? 'bg-violet-600 text-white shadow-sm' : 'text-violet-600 hover:bg-violet-50'"
                            (click)="setPaymentTab('card')">
                      <app-icon name="credit-card" [size]="15" />
                      <span>Tarjeta</span>
                    </button>
                  }
                </div>

                <!-- Tab Content -->
                <div class="min-h-[140px]">
                  @switch (paymentTab()) {
                    @case ('cash') {
                      <div class="flex flex-col items-center bg-gradient-to-br from-emerald-50 to-teal-50 rounded-3xl p-6 border border-emerald-100 shadow-sm animate-fade-in text-center relative overflow-hidden">
                        <app-icon name="banknote" [size]="72" class="pointer-events-none absolute -right-3 -top-3 text-emerald-500/10 rotate-12" />
                        <span class="icon-tile icon-tile-lg icon-tile-emerald mb-3 relative z-10">
                          <app-icon name="banknote" [size]="26" />
                        </span>
                        <h4 class="font-black text-emerald-900 text-sm relative z-10">Pago al Entregar</h4>
                        <p class="text-xs text-emerald-700 mt-2 relative z-10">Por favor ten el monto exacto listo para agilizar tu entrega.</p>
                      </div>
                    }
                    @case ('transfer') {
                      <div class="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-3xl p-4 sm:p-5 border border-blue-100 shadow-sm animate-fade-in relative overflow-hidden">
                        <app-icon name="landmark" [size]="72" class="pointer-events-none absolute -right-3 -top-3 text-blue-500/10 rotate-12" />
                        <div class="flex items-center gap-3 mb-4 relative z-10">
                          <span class="icon-tile icon-tile-sky">
                            <app-icon name="landmark" [size]="22" />
                          </span>
                          <div class="min-w-0">
                            <h4 class="font-black text-blue-900 text-sm leading-tight">Transferencia o depósito</h4>
                            <p class="text-xs text-blue-700/80 mt-0.5">Elige cualquiera de las cuentas disponibles</p>
                          </div>
                        </div>
                        @if (o.paymentAccounts?.length) {
                          <div class="grid gap-3 relative z-10">
                            @for (account of o.paymentAccounts; track account.id) {
                              <article class="min-w-0 rounded-2xl border border-blue-200/70 bg-white/85 p-3 sm:p-4">
                                <div class="flex min-w-0 items-start justify-between gap-2 mb-3">
                                  <div class="min-w-0">
                                    <h5 class="font-black text-blue-950 text-sm break-words">{{ account.alias || account.kindLabel }}</h5>
                                    <p class="text-xs text-blue-700/80 mt-0.5 break-words">{{ account.bankName || account.kindLabel }}</p>
                                  </div>
                                  @if (account.isDefault) {
                                    <span class="shrink-0 rounded-full bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-800">Principal</span>
                                  }
                                </div>
                                <div class="flex min-w-0 items-center gap-2 rounded-xl border border-blue-100 bg-white p-2.5">
                                  <div class="min-w-0 flex-1">
                                    <span class="block text-[10px] font-bold uppercase tracking-wider text-blue-700/70">{{ payoutNumberLabel(account) }}</span>
                                    <span class="block break-all font-mono text-sm font-bold tracking-wide text-blue-950">{{ formatPayoutAccountNumber(account) }}</span>
                                  </div>
                                  <button type="button" class="inline-flex items-center gap-1 min-h-11 min-w-11 shrink-0 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white transition hover:bg-blue-700 active:scale-95"
                                          [attr.aria-label]="'Copiar ' + payoutNumberLabel(account)"
                                          (click)="copyText(account.accountNumber)">
                                    <app-icon name="copy" [size]="13" />
                                    <span>Copiar</span>
                                  </button>
                                </div>
                                <p class="mt-2 text-xs font-medium text-blue-800">A nombre de: <strong>{{ account.holderName }}</strong></p>
                                @if (account.notes) {
                                  <p class="mt-2 break-words rounded-lg bg-blue-50 px-3 py-2 text-xs leading-relaxed text-blue-900">{{ account.notes }}</p>
                                }
                              </article>
                            }
                          </div>
                        } @else {
                          <div class="relative z-10 rounded-2xl border border-dashed border-blue-300 bg-white/75 p-4 text-center">
                            <p class="font-semibold text-blue-950">Esta tienda aún no configuró cuentas para transferencias o depósitos.</p>
                            <p class="mt-1 text-xs text-blue-800">Consulta con tu vendedora para recibir instrucciones de pago.</p>
                          </div>
                        }

                        <!-- Reportar pago / subir comprobante -->
                        @if (o.balanceDue > 0) {
                          <div id="payment-report-card" class="relative z-10 mt-4 rounded-2xl border-2 border-pink-200 bg-white p-4 shadow-sm">
                            @if (!showReportForm()) {
                              <div class="text-center">
                                <p class="text-xs font-bold text-pink-900 mb-2.5">¿Ya realizaste tu transferencia o depósito?</p>
                                <button type="button" (click)="openReportPaymentForm()"
                                        class="inline-flex items-center justify-center gap-2 w-full min-h-12 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 text-white font-black text-xs uppercase tracking-wider shadow-md active:scale-95 transition">
                                  <app-icon name="send" [size]="15" />
                                  <span>Ya pagué — Avisar a {{ storeName() }}</span>
                                </button>
                              </div>
                            } @else {
                              <div class="space-y-3">
                                <div class="flex items-center justify-between">
                                  <h5 class="inline-flex items-center gap-1.5 text-sm font-black text-pink-950">
                                    <app-icon name="receipt" [size]="16" class="text-pink-600" />
                                    <span>Reportar mi pago</span>
                                  </h5>
                                  <button type="button" (click)="showReportForm.set(false)" class="inline-flex items-center gap-1 min-h-11 text-xs font-bold text-pink-500 px-2 py-1">
                                    <app-icon name="x" [size]="14" />
                                    <span>Cerrar</span>
                                  </button>
                                </div>

                                <div class="grid grid-cols-3 gap-1.5">
                                  @for (m of ['Transferencia', 'Depósito OXXO', 'Otro']; track m) {
                                    <button type="button" (click)="reportMethod = m"
                                            class="min-h-11 rounded-xl text-[11px] font-bold border px-2 transition"
                                            [ngClass]="reportMethod === m ? 'bg-pink-500 text-white border-pink-500' : 'bg-pink-50/40 text-pink-900 border-pink-200'">
                                      {{ m }}
                                    </button>
                                  }
                                </div>

                                <div>
                                  <label class="block text-[11px] font-extrabold text-pink-800 mb-1">Monto enviado (MXN)</label>
                                  <input type="number" inputmode="decimal" step="0.01" min="1" [(ngModel)]="reportAmount"
                                         style="font-size:16px"
                                         class="w-full min-h-11 rounded-xl border border-pink-200 px-3 py-2 font-bold text-pink-950 bg-pink-50/30 focus:outline-none focus:border-pink-400" />
                                </div>

                                <div>
                                  <label class="block text-[11px] font-extrabold text-pink-800 mb-1">Folio / referencia o titular (opcional)</label>
                                  <input type="text" [(ngModel)]="reportReference" maxlength="120" style="font-size:16px"
                                         placeholder="Ej. Transferencia de Ana / Folio 8821"
                                         class="w-full min-h-11 rounded-xl border border-pink-200 px-3 py-2 text-base text-pink-950 bg-pink-50/30 focus:outline-none focus:border-pink-400" />
                                </div>

                                <div>
                                  <label class="block text-[11px] font-extrabold text-pink-800 mb-1">Foto o captura del comprobante (opcional)</label>
                                  @if (reportPreviewUrl()) {
                                    <div class="relative inline-block">
                                      <img [src]="reportPreviewUrl()!" alt="Vista previa comprobante" class="h-28 rounded-xl border border-pink-200 object-cover" />
                                      <button type="button" (click)="clearReportFile()" aria-label="Quitar comprobante"
                                              class="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-rose-600 text-white flex items-center justify-center shadow">
                                        <app-icon name="x" [size]="14" />
                                      </button>
                                    </div>
                                  } @else {
                                    <label class="flex items-center justify-center gap-2 min-h-12 rounded-xl border-2 border-dashed border-pink-300 bg-pink-50/40 text-pink-700 text-xs font-bold cursor-pointer px-3 py-2">
                                      <app-icon name="camera" [size]="16" />
                                      <span>Subir captura de comprobante</span>
                                      <input type="file" accept="image/*" class="hidden" (change)="onReportFileSelected($event)" />
                                    </label>
                                  }
                                </div>

                                <div>
                                  <label class="block text-[11px] font-extrabold text-pink-800 mb-1">Nota para la vendedora (opcional)</label>
                                  <input type="text" [(ngModel)]="reportNotes" maxlength="300" style="font-size:16px"
                                         placeholder="Ej. Te envié el total completo"
                                         class="w-full min-h-11 rounded-xl border border-pink-200 px-3 py-2 text-base text-pink-950 bg-pink-50/30 focus:outline-none focus:border-pink-400" />
                                </div>

                                <button type="button" [disabled]="submittingReport()" (click)="submitPaymentReport()"
                                        class="inline-flex items-center justify-center gap-2 w-full min-h-12 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 text-white font-black text-xs uppercase tracking-wider shadow-lg disabled:opacity-50">
                                  <app-icon name="check-circle" [size]="16" />
                                  <span>{{ submittingReport() ? 'Enviando aviso...' : 'Enviar aviso de pago' }}</span>
                                </button>
                              </div>
                            }
                          </div>
                        }
                      </div>
                    }
                    @case ('card') {
                      <div class="bg-gradient-to-br from-violet-50 to-pink-50 rounded-3xl p-5 border border-violet-100 shadow-sm animate-fade-in relative overflow-hidden">
                        <app-icon name="credit-card" [size]="72" class="pointer-events-none absolute -right-3 -top-3 text-violet-500/10 rotate-12" />

                        <!-- Header -->
                        <div class="flex items-center gap-3 mb-4 relative z-10">
                          <span class="icon-tile icon-tile-violet">
                            <app-icon name="credit-card" [size]="22" />
                          </span>
                          <div>
                            <h4 class="font-black text-violet-900 text-sm leading-tight">Pago con Tarjeta</h4>
                            <span class="inline-flex items-center gap-1 text-xs font-bold text-violet-600 uppercase">
                              <app-icon name="shield-check" [size]="13" />
                              <span>Seguro por Mercado Pago</span>
                            </span>
                          </div>
                        </div>

                        <!-- Estado: aprobado -> comprobante -->
                        @if (mpResult()?.status === 'approved' && mpReceipt()) {
                          <div class="relative z-10 animate-fade-in">
                            <div class="bg-white rounded-2xl p-5 border-2 border-emerald-200 shadow-md mb-3">
                              <div class="flex items-center gap-2 mb-4">
                                <app-icon name="check-circle" [size]="22" class="text-emerald-600" />
                                <span class="font-black text-emerald-700 text-base">Pago aprobado</span>
                              </div>
                              <div class="space-y-2 text-sm">
                                <div class="flex justify-between">
                                  <span class="text-gray-500 font-medium">Monto</span>
                                  <span class="font-black text-pink-700">{{ mpReceipt()!.amount | currency:'MXN':'symbol-narrow' }}</span>
                                </div>
                                <div class="flex justify-between">
                                  <span class="text-gray-500 font-medium">Fecha</span>
                                  <span class="font-bold text-gray-700">{{ mpReceipt()!.date | date:'dd/MM/yyyy HH:mm' }}</span>
                                </div>
                                <div class="flex justify-between">
                                  <span class="text-gray-500 font-medium">Referencia</span>
                                  <span class="font-mono font-bold text-gray-700 text-xs">{{ mpReceipt()!.ref }}</span>
                                </div>
                                <div class="flex justify-between">
                                  <span class="text-gray-500 font-medium">Método</span>
                                  <span class="font-bold text-gray-700">Tarjeta</span>
                                </div>
                              </div>
                            </div>
                            <div class="bg-blue-50 rounded-2xl p-4 border border-blue-100 text-center">
                              <p class="inline-flex items-center justify-center gap-1.5 text-sm font-black text-blue-900">
                                <app-icon name="camera" [size]="16" />
                                <span>Guarda una captura de esta pantalla</span>
                              </p>
                            </div>
                          </div>
                        } @else if (mpResult()?.status === 'in_process' || mpResult()?.status === 'pending') {
                          <div class="relative z-10 animate-fade-in">
                            <div class="flex flex-col items-center text-center py-4">
                              <span class="icon-tile icon-tile-lg icon-tile-amber mb-3">
                                <app-icon name="clock" [size]="26" />
                              </span>
                              <p class="font-black text-amber-700 text-base">Pago en revisión</p>
                              <p class="text-xs text-amber-600 mt-2 mb-4">{{ mpResult()?.message }}</p>
                            </div>
                            <div class="bg-amber-50 rounded-2xl p-4 border border-amber-100 text-center">
                              <p class="text-xs text-amber-800 font-medium leading-relaxed">Te avisamos en cuanto se apruebe.</p>
                            </div>
                          </div>
                        } @else if (mpResult()) {
                          <div class="flex flex-col items-center text-center py-4 relative z-10">
                            <span class="icon-tile icon-tile-lg icon-tile-rose mb-3">
                              <app-icon name="alert-circle" [size]="26" />
                            </span>
                            <p class="font-black text-red-700 text-sm">{{ mpResult()?.message }}</p>
                            <button type="button" class="mt-3 min-h-11 bg-violet-500 text-white text-xs font-bold px-5 py-2.5 rounded-full active:scale-95 transition-all shadow-md"
                                    (click)="retryCardPayment()">Intentar de nuevo</button>
                          </div>
                        } @else if (mpProcessing()) {
                          <div class="flex flex-col items-center py-6 gap-3 relative z-10">
                            <div class="w-10 h-10 border-4 border-violet-200 border-t-violet-500 rounded-full animate-spin"></div>
                            <p class="text-sm text-violet-600 font-bold">Procesando tu pago...</p>
                          </div>
                        } @else {
                          <div class="relative z-10">
                            @if (!mpSdkLoaded()) {
                              <div class="flex flex-col items-center py-6 gap-2">
                                <div class="w-8 h-8 border-4 border-violet-200 border-t-violet-500 rounded-full animate-spin"></div>
                                <p class="text-xs text-violet-500 font-bold">Cargando formulario...</p>
                              </div>
                            }
                            <form id="mp-card-form" class="space-y-3" [class.hidden]="!mpSdkLoaded()">
                              <div id="mp-cardNumber" class="mp-iframe-field"></div>
                              <div class="flex gap-2">
                                <div id="mp-expirationDate" class="mp-iframe-field flex-1"></div>
                                <div id="mp-securityCode"   class="mp-iframe-field flex-1"></div>
                              </div>
                              <input type="text" id="mp-cardholderName"
                                     placeholder="Nombre en la tarjeta"
                                     autocomplete="cc-name"
                                     style="font-size:16px"
                                     class="w-full min-h-11 text-base border border-violet-200 rounded-xl px-4 py-3 bg-white/85 text-violet-900 placeholder-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-300">
                              <input type="email" id="mp-cardholderEmail"
                                     placeholder="Correo electrónico"
                                     autocomplete="email"
                                     style="font-size:16px"
                                     class="w-full min-h-11 text-base border border-violet-200 rounded-xl px-4 py-3 bg-white/85 text-violet-900 placeholder-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-300">
                              <select id="mp-issuer" class="hidden"></select>
                              <select id="mp-installments" class="hidden"></select>
                              @if (mpFetching()) {
                                <div class="flex items-center justify-center gap-2 py-1">
                                  <div class="w-3 h-3 border-2 border-violet-300 border-t-violet-500 rounded-full animate-spin"></div>
                                  <span class="text-[11px] text-violet-500 font-bold">Identificando tarjeta...</span>
                                </div>
                              }
                              <button type="submit"
                                      [disabled]="mpProcessing() || mpFetching()"
                                      class="inline-flex items-center justify-center gap-2 w-full min-h-12 bg-gradient-to-r from-violet-500 to-pink-500 text-white font-black text-sm py-3.5 rounded-2xl shadow-lg active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                                <app-icon name="credit-card" [size]="17" />
                                <span>Pagar {{ o.balanceDue | currency:'MXN':'symbol-narrow' }}</span>
                              </button>
                            </form>
                          </div>
                        }
                      </div>
                    }
                  }
                </div>
              </div>

              <!-- Historial de comprobantes reportados y pagos confirmados -->
              @if (o.paymentReports?.length || o.payments?.length) {
                <div class="ov-card p-5 space-y-3">
                  <h4 class="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-pink-700">
                    <app-icon name="receipt" [size]="15" />
                    <span>Historial de pagos</span>
                  </h4>
                  @for (rep of o.paymentReports || []; track rep.id) {
                    <div class="flex items-center justify-between gap-2 rounded-2xl bg-pink-50/50 border border-pink-100 p-3">
                      <div class="min-w-0">
                        <p class="text-sm font-black text-pink-950">{{ rep.amount | currency:'MXN':'symbol-narrow' }} · {{ rep.method }}</p>
                        <p class="text-[11px] text-pink-700/80">{{ rep.createdAt | date:'d MMM, h:mm a' }} @if (rep.reference) { · {{ rep.reference }} }</p>
                        @if (rep.proofImageUrl) {
                          <button type="button" (click)="evidenceLightbox.set(rep.proofImageUrl)"
                                  class="mt-1 inline-flex items-center gap-1 text-[11px] font-extrabold text-pink-600 underline">
                            <app-icon name="paperclip" [size]="12" />
                            <span>Ver comprobante</span>
                          </button>
                        }
                        @if (rep.status === 'Rejected' && rep.rejectionReason) {
                          <p class="text-[11px] font-bold text-rose-700 mt-0.5">Motivo: {{ rep.rejectionReason }}</p>
                        }
                      </div>
                      <span class="inline-flex shrink-0 items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black"
                            [ngClass]="{
                              'bg-amber-100 text-amber-800': rep.status === 'Pending',
                              'bg-emerald-100 text-emerald-800': rep.status === 'Confirmed',
                              'bg-rose-100 text-rose-800': rep.status === 'Rejected'
                            }">
                        <app-icon [name]="rep.status === 'Pending' ? 'clock' : (rep.status === 'Confirmed' ? 'check-circle' : 'x-circle')" [size]="11" />
                        <span>{{ rep.status === 'Pending' ? 'En revisión' : (rep.status === 'Confirmed' ? 'Confirmado' : 'Rechazado') }}</span>
                      </span>
                    </div>
                  }
                  @for (p of o.payments || []; track p.id) {
                    <div class="flex items-center justify-between gap-2 rounded-2xl bg-emerald-50/60 border border-emerald-100 p-3">
                      <div>
                        <p class="text-sm font-black text-emerald-900">{{ p.amount | currency:'MXN':'symbol-narrow' }} · {{ p.method }}</p>
                        <p class="text-[11px] text-emerald-700/80">{{ p.date | date:'d MMM, h:mm a' }}</p>
                      </div>
                      <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                        <app-icon name="check-circle" [size]="11" />
                        <span>Abonado</span>
                      </span>
                    </div>
                  }
                </div>
              }
            </div>
          }

          @if (activeTab() === 'details') {
            <!-- ════════════ TAB: DETALLE ════════════ -->
            <div class="animate-fade-in-up space-y-6">

              <!-- Ticket (Order Items) -->
              <div id="ticket-content" class="ov-card p-7 relative overflow-hidden">
                <div class="absolute -top-10 -right-10 w-40 h-40 bg-pink-50 rounded-full blur-3xl opacity-50"></div>
                <h3 class="ov-heading flex items-center justify-center gap-2 text-lg font-black text-pink-900 mb-6">
                  <app-icon name="receipt" [size]="19" class="text-pink-600" />
                  <span>Tu Ticket</span>
                </h3>

                <div class="space-y-4 mb-8">
                  @for (item of o.items; track item.id) {
                    <div class="flex justify-between items-center group order-item">
                      <div class="flex flex-col">
                        <span class="font-bold text-pink-950 text-sm leading-tight group-hover:text-pink-600 transition-colors">{{ item.productName }}</span>
                        <div class="flex items-center gap-2">
                          <span class="text-[10px] font-black text-pink-400 uppercase tracking-widest">x{{ item.quantity }}</span>
                          @if (item.variant) {
                            <span class="text-[9px] font-black text-white bg-pink-400 px-1.5 py-0.5 rounded-md uppercase tracking-tighter">{{ item.variant }}</span>
                          }
                        </div>
                      </div>
                      <span class="font-black text-pink-600">{{ item.lineTotal | currency:'MXN':'symbol-narrow' }}</span>
                    </div>
                  }
                </div>

                <div id="ticket-line" class="w-full border-t-2 border-dashed border-pink-100 my-6"></div>

                <div id="ticket-totals" class="space-y-3">
                  <div class="flex justify-between text-xs font-bold text-pink-800/65 uppercase tracking-widest">
                    <span>Subtotal</span>
                    <span>{{ o.subtotal | currency:'MXN':'symbol-narrow' }}</span>
                  </div>
                  @if (o.shippingCost > 0) {
                    <div class="flex justify-between text-xs font-bold text-pink-800/65 uppercase tracking-widest">
                      <span class="inline-flex items-center gap-1.5">
                        <app-icon name="truck" [size]="13" />
                        <span>Envío</span>
                      </span>
                      <span>{{ o.shippingCost | currency:'MXN':'symbol-narrow' }}</span>
                    </div>
                  }
                  <div class="flex justify-between text-xl font-black text-pink-950 pt-3 border-t border-pink-50">
                    <span class="ov-heading">Total</span>
                    <span class="ov-heading">{{ o.total | currency:'MXN':'symbol-narrow' }}</span>
                  </div>
                </div>

                <!-- Pending Confirmation Card (Relocated) -->
                @if (o.status === 'Pending') {
                  <div id="confirm-card" class="mt-8 bg-gradient-to-br from-pink-500 to-rose-500 rounded-[2.2rem] p-7 text-white text-center shadow-xl group animate-bounce-subtle">
                    <h3 class="ov-heading text-xl font-black uppercase tracking-wider mb-2">¡Todo se ve increíble!</h3>
                    <p class="text-xs font-medium opacity-90 mb-6">Confirma tu pedido para empezar a prepararlo con mucho cariño.</p>
                    <button id="confirm-btn" type="button" (click)="confirmOrder($event)"
                            class="inline-flex items-center justify-center gap-2 w-full min-h-14 py-4 rounded-2xl bg-white text-pink-600 font-black uppercase tracking-widest shadow-2xl active:scale-95 transition-all text-sm">
                      <span id="btn-heart-icon" class="inline-flex">
                        <app-icon name="heart" [size]="17" [filled]="true" />
                      </span>
                      <span>Sí, confirmar pedido</span>
                    </button>
                  </div>
                }
              </div>

              <!-- Delivery Instructions -->
              <div class="ov-card p-6 relative overflow-hidden group">
                <h4 class="text-[10px] font-black text-pink-500 uppercase tracking-[0.2em] mb-3 flex items-center gap-2">
                  <app-icon name="map-pin" [size]="14" />
                  <span>Instrucciones</span>
                  @if (savingInstructions()) { <span class="w-2 h-2 bg-pink-400 rounded-full animate-ping"></span> }
                </h4>

                @if (isEditingInstructions()) {
                  <textarea [(ngModel)]="localInstructions" rows="3" inputmode="text" enterkeyhint="done" style="font-size:16px" class="w-full bg-pink-50/50 border-2 border-pink-100 rounded-2xl p-4 text-base focus:outline-none focus:border-pink-300 transition-all font-medium" placeholder="Escribe aquí señas particulares..."></textarea>
                  <div class="flex gap-2 mt-3">
                    <button type="button" (click)="saveInstructions()" class="inline-flex items-center justify-center gap-1.5 flex-1 min-h-11 bg-pink-500 text-white font-black py-3 rounded-xl text-xs uppercase tracking-widest shadow-lg">
                      <app-icon name="save" [size]="14" />
                      <span>Guardar</span>
                    </button>
                    <button type="button" (click)="isEditingInstructions.set(false)" class="min-h-11 px-4 py-3 bg-gray-100 text-gray-600 font-bold rounded-xl text-xs uppercase tracking-widest">Cerrar</button>
                  </div>
                } @else {
                  <div (click)="startEditingInstructions()" class="cursor-pointer min-h-[60px] flex flex-col justify-center">
                    <p class="text-sm text-pink-900 font-medium italic">{{ o.deliveryInstructions || 'Toca para agregar referencias de tu domicilio.' }}</p>
                    <span class="inline-flex items-center gap-1 text-[10px] font-black text-pink-500 mt-2 uppercase tracking-widest group-hover:text-pink-700 transition-all">
                      <app-icon name="edit" [size]="12" />
                      <span>Editar Instrucciones</span>
                    </span>
                  </div>
                }
              </div>

            </div>
          }

          <!-- Chat Modal Overlay -->
          @if (isChatOpen()) {
            <div class="fixed inset-0 z-[60] flex items-center justify-center p-4 animate-fade-in">
              <div class="absolute inset-0 bg-pink-900/40 backdrop-blur-sm" (click)="isChatOpen.set(false)"></div>

              <div class="relative w-full max-w-sm bg-white rounded-[2.2rem] shadow-2xl border border-pink-100 overflow-hidden flex flex-col h-[70vh] animate-bounce-up-y-only">
                <!-- Chat Header -->
                <div class="bg-gradient-to-r from-pink-500 to-rose-400 p-4 shrink-0 flex items-center justify-between">
                  <div class="flex items-center gap-3 text-white">
                    <span class="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center">
                      <app-icon name="message-circle" [size]="20" />
                    </span>
                    <div>
                      <h3 class="ov-heading font-black leading-none text-lg">Soporte & Entregas</h3>
                      <p class="text-pink-100 text-[9px] font-bold uppercase tracking-widest mt-1">Chat del pedido</p>
                    </div>
                  </div>
                  <button type="button" (click)="isChatOpen.set(false)" aria-label="Cerrar chat" class="w-11 h-11 rounded-full bg-white/20 text-white flex items-center justify-center hover:bg-white/30 transition-colors">
                    <app-icon name="x" [size]="18" />
                  </button>
                </div>

                <!-- Messages -->
                <div id="modal-chat-box" class="flex-1 overflow-y-auto p-4 space-y-4 bg-pink-50/30">
                  <!-- Security Notice -->
                  <div class="flex justify-center mb-4">
                    <div class="bg-blue-50/75 border border-blue-100 rounded-2xl px-4 py-2 flex items-center gap-2">
                      <app-icon name="shield-check" [size]="14" class="text-blue-600" />
                      <p class="text-[9px] text-blue-600 font-bold uppercase tracking-wider">Chat Seguro & Monitoreado</p>
                    </div>
                  </div>

                  @if (chatMessages().length === 0) {
                    <div class="h-full flex flex-col justify-center items-center opacity-50">
                      <span class="icon-tile icon-tile-lg mb-3">
                        <app-icon name="message-circle" [size]="26" />
                      </span>
                      <p class="text-pink-800 font-bold text-center text-xs">¡Escríbenos si tienes dudas!</p>
                    </div>
                  }
                  @for (m of chatMessages(); track m.id) {
                    <div class="flex flex-col max-w-[85%]" [ngClass]="m.sender === 'Client' ? 'self-end items-end' : 'self-start items-start'">
                      @if (m.sender !== 'Client') {
                        <span class="inline-flex items-center gap-1 text-[9px] font-black uppercase text-pink-500 ml-2 mb-0.5 tracking-wider">
                          <app-icon [name]="m.sender === 'Admin' ? 'life-buoy' : 'truck'" [size]="11" />
                          <span>{{ m.sender === 'Admin' ? 'Soporte' : 'Repartidor' }}</span>
                        </span>
                      }
                      <div class="p-3 shadow-sm border"
                           [ngClass]="m.sender === 'Client' ?
                              'bg-pink-500 text-white rounded-[1.2rem] rounded-tr-md border-pink-400' :
                              'bg-white text-pink-900 rounded-[1.2rem] rounded-tl-md border-pink-100'">
                        <p class="text-sm leading-relaxed">{{ m.text }}</p>
                      </div>
                    </div>
                  }
                </div>

                <!-- Input -->
                <div class="p-3.5 bg-white border-t border-pink-50">
                  <div class="flex gap-2">
                    <input type="text" inputmode="text" enterkeyhint="send" style="font-size:16px" [(ngModel)]="newChatMessage" (keyup.enter)="sendChatMessage()"
                           class="flex-1 min-h-11 bg-pink-50/50 border-2 border-pink-100 rounded-full px-5 py-2.5 text-base focus:outline-none focus:border-pink-300 font-medium"
                           placeholder="Escribe tu mensaje..." />
                    <button type="button" (click)="sendChatMessage()" [disabled]="!newChatMessage.trim() || sendingChat()" aria-label="Enviar mensaje"
                            class="w-12 h-12 bg-pink-500 rounded-full flex items-center justify-center text-white shadow-lg disabled:opacity-50 shrink-0">
                      <app-icon name="send" [size]="18" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          }

          <!-- ════════════ NOTIFICACIONES + INSTALA NENI'S APP (MULTI-VENDEDORA) ════════════ -->
          <section class="mt-8 space-y-4 animate-fade-in-up">

            <!-- Card 1: Notificaciones Push -->
            <div id="notifications-card" class="rounded-[2rem] p-5 border shadow-sm transition-all"
                 [ngClass]="pushState() === 'active'
                   ? 'bg-gradient-to-br from-emerald-50 via-white to-pink-50 border-emerald-200'
                   : 'bg-white/95 border-pink-200'">
              <div class="flex items-start gap-3">
                <span class="icon-tile shrink-0"
                      [class.icon-tile-emerald]="pushState() === 'active'"
                      [class.icon-tile-rose]="pushState() === 'denied'">
                  <app-icon [name]="pushState() === 'denied' ? 'bell-off' : 'bell'" [size]="20" />
                </span>
                <div class="min-w-0 flex-1">
                  @if (pushState() === 'active') {
                    <h3 class="text-sm font-black text-emerald-800">¡Notificaciones activas para tu pedido!</h3>
                    <p class="text-xs text-emerald-700/85 mt-1 leading-relaxed">
                      Te avisaremos al instante cuando {{ storeName() }} confirme tu pago, empaque tu pedido y cuando tu repartidor vaya en camino.
                    </p>
                  } @else if (pushState() === 'ios-needs-pwa') {
                    <h3 class="text-sm font-black text-pink-950">Activa notificaciones en tu iPhone</h3>
                    <p class="text-xs text-pink-800/85 mt-1 leading-relaxed">
                      En iPhone, primero agrega Neni's App a tu pantalla de inicio (te mostramos abajo cómo en 2 toques) y ábrela desde ahí para activar tus alertas al instante.
                    </p>
                  } @else if (pushState() === 'denied') {
                    <h3 class="text-sm font-black text-pink-950">Tienes las notificaciones bloqueadas</h3>
                    <p class="text-xs text-pink-800/85 mt-1 leading-relaxed">
                      Toca el icono de candado/ajustes junto a la barra de dirección de tu navegador y permite las notificaciones para no perderte tus avisos de entrega.
                    </p>
                  } @else {
                    <h3 class="text-sm font-black text-pink-950">Activa las notificaciones de tu pedido</h3>
                    <p class="text-xs text-pink-800/85 mt-1 leading-relaxed">
                      Entérate al momento cuando {{ storeName() }} confirme tu pago, prepare tu paquete o el repartidor vaya llegando a tu casa.
                    </p>
                  }
                </div>
              </div>

              @if (pushState() === 'prompt' || pushState() === 'idle') {
                <button type="button" [disabled]="enablingPush()" (click)="enableNotifications()"
                        class="mt-4 inline-flex items-center justify-center gap-2 w-full min-h-12 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 text-white font-black text-xs uppercase tracking-wider shadow-md active:scale-95 transition disabled:opacity-50">
                  <app-icon name="bell" [size]="15" />
                  <span>{{ enablingPush() ? 'Activando notificaciones...' : 'Activar notificaciones ahora' }}</span>
                </button>
              }
            </div>

            <!-- Card 2: Instala Neni's App & Multi-Vendedora -->
            <div id="install-nenis-card"
                 class="relative overflow-hidden rounded-[2.2rem] p-6 border-2 border-pink-300 bg-gradient-to-br from-pink-500 via-rose-500 to-fuchsia-600 text-white shadow-xl">
              <div class="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-white/10 blur-2xl pointer-events-none"></div>
              <div class="relative z-10">
                <div class="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider mb-3">
                  <app-icon name="sparkles" [size]="12" />
                  <span>Gratis · Todas tus vendedoras en una app</span>
                </div>

                <h3 class="ov-heading text-xl font-black leading-tight">
                  Instala Neni's App y lleva el control de todas tus compras
                </h3>

                <p class="text-xs text-pink-50/95 leading-relaxed mt-2">
                  No solo para {{ storeName() }}: si instalas <strong>Neni's App</strong>, puedes llevar el registro de tus pedidos, pagos, puntos y rastreo en vivo con <strong>todas las vendedoras que usen Neni's App</strong>, además de recibir notificaciones al instante.
                </p>

                <div class="grid grid-cols-2 gap-2 my-4 text-[11px] font-extrabold">
                  <div class="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2">
                    <app-icon name="store" [size]="14" />
                    <span>Todas tus tiendas</span>
                  </div>
                  <div class="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2">
                    <app-icon name="bell" [size]="14" />
                    <span>Avisos al instante</span>
                  </div>
                  <div class="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2">
                    <app-icon name="gem" [size]="14" />
                    <span>Puntos y saldos</span>
                  </div>
                  <div class="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2">
                    <app-icon name="zap" [size]="14" />
                    <span>Sin ocupar espacio</span>
                  </div>
                </div>

                <div class="space-y-2.5">
                  <a [routerLink]="['/mis-compras']" [queryParams]="{ claimToken: orderToken() }"
                     class="flex items-center justify-center gap-2 w-full min-h-12 rounded-2xl bg-white text-pink-600 font-black text-xs uppercase tracking-wider shadow-lg active:scale-95 transition">
                    <app-icon name="shopping-bag" [size]="15" />
                    <span>Guardar pedido y ver mis compras</span>
                    <app-icon name="arrow-right" [size]="15" />
                  </a>

                  @if (pwaInstall.canInstall()) {
                    <button type="button" (click)="installPwa()"
                            class="inline-flex items-center justify-center gap-2 w-full min-h-12 rounded-2xl bg-pink-950/35 hover:bg-pink-950/45 border border-white/40 text-white font-black text-xs uppercase tracking-wider active:scale-95 transition">
                      <app-icon name="smartphone" [size]="15" />
                      <span>Instalar Neni's App en mi celular</span>
                    </button>
                  } @else if (pwaInstall.isInstalled()) {
                    <div class="inline-flex items-center justify-center gap-1.5 w-full rounded-2xl bg-white/20 px-4 py-2.5 text-center text-xs font-black">
                      <app-icon name="check-circle" [size]="15" />
                      <span>¡Ya tienes Neni's App instalada!</span>
                    </div>
                  } @else {
                    <button type="button" (click)="showInstallGuide.set(!showInstallGuide())"
                            class="inline-flex items-center justify-center gap-1.5 w-full min-h-11 rounded-2xl bg-pink-950/30 border border-white/35 text-white font-extrabold text-xs active:scale-95 transition">
                      <app-icon [name]="showInstallGuide() ? 'chevron-up' : 'smartphone'" [size]="15" />
                      <span>{{ showInstallGuide() ? 'Ocultar pasos de instalación' : '¿Cómo instalar Neni\'s App? (2 pasos)' }}</span>
                    </button>
                  }

                  @if (showInstallGuide()) {
                    <div class="rounded-2xl bg-white/95 text-pink-950 p-4 text-xs space-y-2 shadow-inner animate-fade-in">
                      @if (pwaInstall.isInAppBrowser()) {
                        <p class="font-black text-pink-700">Estás viendo este enlace dentro de Facebook / Messenger / Instagram:</p>
                        <p><strong>Paso 1:</strong> Toca el menú de opciones en la esquina y elige <strong>"Abrir en Chrome"</strong> (Android) o <strong>"Abrir en Safari"</strong> (iPhone).</p>
                        <p><strong>Paso 2:</strong> Ya abierto ahí, elige <strong>"Instalar app"</strong> o <strong>"Agregar a pantalla de inicio"</strong> y activa tus notificaciones.</p>
                      } @else if (pwaInstall.isIos()) {
                        <p class="font-black text-pink-700">Para instalar en iPhone / iPad (Safari):</p>
                        <p><strong>Paso 1:</strong> Toca el botón <strong>Compartir</strong> <app-icon name="share" [size]="13" /> en la parte inferior de Safari.</p>
                        <p><strong>Paso 2:</strong> Desliza hacia arriba, elige <strong>"Agregar a pantalla de inicio"</strong> <app-icon name="plus" [size]="13" /> y toca <strong>Agregar</strong>.</p>
                        <p class="text-[11px] text-pink-700">¡Listo! Abre Neni's App desde tu pantalla y podrás activar tus notificaciones.</p>
                      } @else {
                        <p class="font-black text-pink-700">Para instalar en Android / Chrome:</p>
                        <p><strong>Paso 1:</strong> Toca el menú de opciones arriba a la derecha en Chrome.</p>
                        <p><strong>Paso 2:</strong> Elige <strong>"Instalar aplicación"</strong> o <strong>"Agregar a pantalla principal"</strong>.</p>
                      }
                    </div>
                  }
                </div>
              </div>
            </div>
          </section>

          <p class="flex items-center justify-center gap-1.5 text-center mt-10 mb-8 text-pink-500/80 text-xs font-bold">
            <span>Hecho con</span>
            <app-icon name="heart" [size]="13" [filled]="true" class="text-pink-500" />
            <span>en Neni's App para ti</span>
          </p>

          <!-- Action Toast Notification -->
          @if (toastVisible()) {
            <div class="fixed bottom-6 left-0 right-0 z-[100] flex justify-center pointer-events-none px-4">
              <div class="animate-bounce-up-y-only pointer-events-auto">
                <div class="bg-[#5a2645]/95 backdrop-blur-md text-white text-sm font-medium px-5 py-3.5 rounded-full shadow-2xl flex items-center gap-2.5 border border-pink-400/30">
                  <app-icon name="sparkles" [size]="16" class="text-pink-300" />
                  <span class="font-bold">{{ toastMessage() }}</span>
                </div>
              </div>
            </div>
          }

          <!-- Lightbox de foto de evidencia -->
          @if (evidenceLightbox()) {
            <div class="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
                 (click)="evidenceLightbox.set(null)">
              <img [src]="resolveImageUrl(evidenceLightbox()!)" alt="Foto de evidencia"
                   class="max-w-full max-h-full rounded-3xl shadow-2xl object-contain border-2 border-white/10" />
              <button type="button" aria-label="Cerrar vista previa" class="absolute top-5 right-5 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center"
                      (click)="evidenceLightbox.set(null)">
                <app-icon name="x" [size]="20" />
              </button>
            </div>
          }

          <!-- Chat de pedido -->
          @if (order()) {
            <div id="support-chat-fab" class="fixed bottom-6 right-5 z-40 flex flex-col items-end gap-3 pointer-events-none">
              @if (isUnboxed()) {
                <button id="order-tour-button" type="button" (click)="startTour()" aria-label="Ver guía del pedido"
                        class="pointer-events-auto w-12 h-12 rounded-full bg-gradient-to-br from-pink-100 to-rose-200 text-pink-700 flex items-center justify-center shadow-lg border-2 border-white hover:scale-105 active:scale-95 transition-all relative group">
                  <app-icon name="help-circle" [size]="20" />
                  <span class="absolute right-full mr-3 bg-gray-900 text-white text-[9px] font-bold px-3 py-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">Ver guía del pedido</span>
                </button>
              }
              <button id="chat-fab" type="button" (click)="isChatOpen.set(true); unreadMessages.set(false)" aria-label="Abrir chat de ayuda"
                      class="pointer-events-auto w-14 h-14 bg-white text-pink-600 rounded-full flex items-center justify-center shadow-xl border-2 border-pink-100 hover:scale-110 active:scale-95 transition-all relative group animate-float">
                <app-icon name="message-circle" [size]="24" />
                @if (unreadMessages()) {
                  <span class="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full border-2 border-white animate-pulse"></span>
                }
                <!-- Tooltip -->
                <span class="absolute right-full mr-3 bg-gray-900 text-white text-[9px] font-bold px-3 py-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                  Chat de Ayuda
                </span>
              </button>
            </div>
          }

          <!-- Guía rápida del pedido -->
          @if (tourActive()) {
            <div class="fixed inset-0 z-[100] pointer-events-none overflow-hidden animate-fade-in">
              <!-- Spotlight Path Overlay (Even-Odd logic for robust masking) -->
              <svg class="w-full h-full pointer-events-auto">
                <path [attr.d]="tourPath()"
                      fill="rgba(80, 7, 36, 0.75)"
                      fill-rule="evenodd"
                      class="backdrop-blur-[2px] transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]" />
              </svg>

              <div class="fixed left-0 right-0 z-[101] pointer-events-auto flex justify-center px-4 transition-all duration-700 ease-[cubic-bezier(0.34,1.56,0.64,1)] animate-bounce-up-y-only"
                   [class.top-28]="tourPlacement() === 'top'"
                   [class.bottom-8]="tourPlacement() === 'bottom'">
                <div class="w-full max-w-[380px] bg-white rounded-[2.2rem] p-6 shadow-[0_20px_50px_rgba(244,114,182,0.4)] border-4 border-pink-300 relative">

                  <div class="flex items-center gap-4 mb-4">
                    <span class="icon-tile icon-tile-lg animate-bounce-subtle shrink-0">
                      <app-icon name="sparkles" [size]="26" />
                    </span>
                    <div>
                      <div class="flex items-center gap-2 mb-1">
                        <span class="text-[10px] font-black text-pink-500 uppercase tracking-[0.2em] leading-none">Guía de tu pedido</span>
                        <div class="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></div>
                      </div>
                      <p class="ov-heading font-black text-pink-950 leading-none text-lg">Paso {{ currentTourStep() + 1 }} de {{ dynamicTourSteps().length }}</p>
                    </div>
                  </div>

                  <p class="text-[15px] text-pink-900 font-medium leading-relaxed mb-6">
                    {{ dynamicTourSteps()[currentTourStep()].msg }}
                  </p>

                  <div class="flex gap-2">
                    <button type="button" (click)="closeTour()" class="min-h-11 px-4 py-2.5 bg-gray-50 hover:bg-gray-100 text-gray-500 text-xs font-black rounded-2xl uppercase tracking-widest transition-colors">Omitir</button>
                    <div class="flex-grow"></div>
                    @if (currentTourStep() > 0) {
                      <button type="button" (click)="prevStep()" class="min-h-11 px-4 py-2.5 bg-pink-50 hover:bg-pink-100 text-pink-600 text-xs font-black rounded-2xl uppercase tracking-widest transition-colors">Atrás</button>
                    }
                    <button type="button" (click)="nextStep()" class="inline-flex items-center gap-1.5 min-h-11 px-5 py-2.5 bg-gradient-to-r from-pink-500 to-rose-500 text-white text-xs font-black rounded-2xl uppercase tracking-widest shadow-xl shadow-pink-200 active:scale-95 transition-all outline-none focus:ring-4 focus:ring-pink-200">
                      <span>{{ currentTourStep() === dynamicTourSteps().length - 1 ? '¡Listo!' : 'Siguiente' }}</span>
                      <app-icon [name]="currentTourStep() === dynamicTourSteps().length - 1 ? 'check' : 'arrow-right'" [size]="14" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          }
        }
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      color-scheme: light;
    }

    .ov-page {
      padding:
        max(1.75rem, env(safe-area-inset-top))
        max(1rem, env(safe-area-inset-right))
        max(6rem, env(safe-area-inset-bottom))
        max(1rem, env(safe-area-inset-left));
      color: var(--nenis-ink, #5a2645);
      font-family: var(--font-body, 'Quicksand', sans-serif);
      background:
        radial-gradient(circle at 12% 10%, rgba(255, 255, 255, 0.88) 0 4px, transparent 5px),
        radial-gradient(circle at 86% 24%, rgba(255, 255, 255, 0.72) 0 3px, transparent 4px),
        radial-gradient(circle at 18% 76%, rgba(255, 255, 255, 0.7) 0 4px, transparent 5px),
        linear-gradient(155deg, #fff5f9 0%, #fbf2ff 48%, #fff8f5 100%);
      background-size: 130px 130px, 165px 165px, 145px 145px, auto;
      -webkit-font-smoothing: antialiased;
      -webkit-tap-highlight-color: transparent;
    }

    .ov-heading {
      font-family: var(--font-headings, 'Quicksand', sans-serif);
    }

    .ov-card {
      background: var(--nenis-surface, rgba(255, 252, 254, 0.92));
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1.5px solid var(--nenis-border, rgba(239, 190, 215, 0.72));
      border-radius: 2rem;
      box-shadow: var(--shadow-coquette, 0 14px 36px -14px rgba(178, 86, 137, 0.16));
    }

    @keyframes float {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-12px); }
    }
    @keyframes float-delayed {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-9px); }
    }
    @keyframes pulse-slow {
      0%, 100% { opacity: 0.45; transform: scale(1); }
      50% { opacity: 0.9; transform: scale(1.08); }
    }
    @keyframes fade-in-up {
      from { opacity: 0; transform: translateY(24px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes fade-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes bounce-subtle {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-3px); }
    }
    @keyframes bounce-up-y-only {
      0% { opacity: 0; transform: translateY(100vh); }
      60% { opacity: 1; transform: translateY(-15px); }
      80% { transform: translateY(5px); }
      100% { transform: translateY(0); }
    }

    .animate-float { animation: float 6s ease-in-out infinite; }
    .animate-float-delayed { animation: float-delayed 5s ease-in-out infinite; animation-delay: 2s; }
    .animate-pulse-slow { animation: pulse-slow 4s ease-in-out infinite; }
    .animate-fade-in-up { animation: fade-in-up 0.7s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .animate-fade-in { animation: fade-in 0.35s ease-out both; }
    .animate-bounce-subtle { animation: bounce-subtle 2s infinite; }
    .animate-bounce-up-y-only { animation: bounce-up-y-only 0.6s cubic-bezier(0.16, 1, 0.3, 1) both; }

    /* MercadoPago iframe containers */
    .mp-iframe-field {
      height: 46px;
      border: 1px solid #ddd6fe;
      border-radius: 0.75rem;
      background: rgba(255, 255, 255, 0.85);
      overflow: hidden;
      display: flex;
      align-items: center;
      padding: 0 12px;
    }
    .mp-iframe-field iframe { width: 100%; height: 100%; border: none; }
  `]
})
export class OrderViewComponent implements OnInit, OnDestroy, AfterViewInit {

  private accessToken = '';
  orderToken = signal('');

  order = signal<any | null>(null);
  storeName = computed(() => this.order()?.businessName || "Neni's App");
  pendingPaymentReport = computed<OrderPaymentReportDto | null>(() => {
    const reports: OrderPaymentReportDto[] = this.order()?.paymentReports || [];
    return reports.find(r => r.status === 'Pending') ?? null;
  });
  rejectedPaymentReport = computed<OrderPaymentReportDto | null>(() => {
    const reports: OrderPaymentReportDto[] = this.order()?.paymentReports || [];
    if (reports.some(r => r.status === 'Pending')) return null;
    return reports.find(r => r.status === 'Rejected') ?? null;
  });

  // Payment report form state
  showReportForm = signal(false);
  reportMethod = 'Transferencia';
  reportAmount: number | null = null;
  reportReference = '';
  reportNotes = '';
  reportFile: File | null = null;
  reportPreviewUrl = signal<string | null>(null);
  submittingReport = signal(false);

  // Delivery rating state
  ratingStars = signal(5);
  ratingReasons = signal<string[]>([]);
  ratingComment = '';
  submittingRating = signal(false);
  readonly ratingReasonOptions: { value: string; icon: AppIconName }[] = [
    { value: 'El producto', icon: 'gift' },
    { value: 'La entrega', icon: 'zap' },
    { value: 'Atención', icon: 'heart' },
    { value: 'Empaque', icon: 'package' }
  ];

  // Push notifications & PWA install state
  pushState = signal<'idle' | 'prompt' | 'active' | 'denied' | 'ios-needs-pwa' | 'unsupported'>('idle');
  enablingPush = signal(false);
  showInstallGuide = signal(false);

  // UI states
  isUnboxed = signal(true); // Default true until loaded
  unboxingAnim = signal(false);
  showSurprise = signal(false);
  totalAbonado = computed(() => {
    const o = this.order();
    if (!o || !o.payments) return 0;
    return o.payments.reduce((sum: number, p: any) => sum + p.amount, 0);
  });

  loading = signal(true);
  expired = signal(false);
  notFound = signal(false);

  // Live Tracking
  driverLocation = signal<{ latitude: number, longitude: number } | null>(null);
  clientCoords = signal<{ lat: number, lng: number } | null>(null);
  isNearby = computed(() => {
    const loc = this.driverLocation();
    const ord = this.order();
    if (!loc || !ord || ord.status !== 'InTransit') return false;
    return true;
  });

  // Map ETA
  etaText = signal<string>('');

  paymentTab = signal<'cash' | 'transfer' | 'card'>('transfer');

  // MercadoPago card payment
  mpSdkLoaded = signal(false);
  mpProcessing = signal(false);
  mpFetching = signal(false);
  mpResult = signal<{ status: string; message: string } | null>(null);
  mpReceipt = signal<{ amount: number; date: Date; ref: string } | null>(null);
  private mp: any = null;
  private cardFormInstance: any = null;

  toastVisible = signal(false);
  toastMessage = signal('');
  private toastTimeout: any;

  evidenceLightbox = signal<string | null>(null);

  resolveImageUrl(url: string): string {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  // Timeline State
  timelineSteps = signal<{ label: string, date: Date | null, done: boolean, active: boolean, icon: AppIconName }[]>([]);

  // Delivery Instructions State
  isEditingInstructions = signal(false);
  savingInstructions = signal(false);
  localInstructions = '';

  // UI Layout State
  activeTab = signal<'status' | 'payment' | 'details'>('details');
  isChatOpen = signal(false);

  // Chat State
  chatMessages = signal<any[]>([]);
  newChatMessage = '';
  sendingChat = signal(false);
  unreadMessages = signal(false);

  // --- TOUR STATE ---
  tourActive = signal(false);
  currentTourStep = signal(0);
  tourHole = signal({ top: 0, left: 0, width: 0, height: 0, radius: 24 });
  tourPlacement = signal<'top' | 'bottom'>('bottom');

  tourPath = computed(() => {
    const h = this.tourHole();
    const wW = window.innerWidth;
    const wH = window.innerHeight;

    const d0 = `M 0 0 H ${wW} V ${wH} H 0 Z`;

    const padding = 10;
    const x = h.left - padding;
    const y = h.top - padding;
    const w = h.width + (padding * 2);
    const height = h.height + (padding * 2);
    const r = h.radius || 24;

    const d1 = `M ${x} ${y + r} ` +
      `A ${r} ${r} 0 0 1 ${x + r} ${y} ` +
      `H ${x + w - r} ` +
      `A ${r} ${r} 0 0 1 ${x + w} ${y + r} ` +
      `V ${y + height - r} ` +
      `A ${r} ${r} 0 0 1 ${x + w - r} ${y + height} ` +
      `H ${x + r} ` +
      `A ${r} ${r} 0 0 1 ${x} ${y + height - r} ` +
      `Z`;

    return `${d0} ${d1}`;
  });

  dynamicTourSteps = computed(() => {
    const o = this.order();
    if (!o) return [];

    const steps: { target: string, msg: string, tab?: 'status' | 'payment' | 'details', modal?: boolean }[] = [
      { target: '#view-header', msg: '¡Hola! Aquí puedes consultar tu pedido, tus métodos de pago y el seguimiento de la entrega.' },
      { target: '#nav-tabs', msg: 'Aquí tienes tus 3 pestañas principales: Detalle de Pedido, Métodos de Pago y Rastreo en Vivo.' },
      { target: '#ticket-content', msg: 'En "Pedido" tienes tu ticket detallado. ¡Revisa que todo esté perfecto!', tab: 'details' }
    ];

    if (o.status === 'Pending') {
      steps.push({ target: '#confirm-card', msg: 'Una vez que revises tus productos, no olvides confirmar tu pedido aquí abajo. ¡Es el paso más importante!', tab: 'details' });
    }

    if (o.balanceDue > 0) {
      steps.push({ target: '#payment-methods', msg: 'En la pestaña de "Pago" encontrarás las cuentas para liquidar tu saldo de forma segura.', tab: 'payment' });
    }

    if (o.status === 'InRoute' || o.status === 'InTransit') {
      steps.push({ target: '#nav-tabs', msg: 'En "Estado" podrás seguir al repartidor en tiempo real y ver cuántas entregas faltan.', tab: 'status' });
    }

    steps.push({ target: '#chat-fab', msg: 'Si tienes alguna duda, usa esta burbuja para chatear directamente con nosotros o el repartidor.' });

    return steps;
  });

  startTour() {
    this.tourActive.set(true);
    this.currentTourStep.set(0);
    this.updateHole();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  nextStep() {
    if (this.currentTourStep() < this.dynamicTourSteps().length - 1) {
      this.currentTourStep.update(s => s + 1);
      this.updateHole();
    } else {
      this.closeTour();
    }
  }

  prevStep() {
    if (this.currentTourStep() > 0) {
      this.currentTourStep.update(s => s - 1);
      this.updateHole();
    }
  }

  closeTour() {
    this.tourActive.set(false);
    localStorage.setItem('nenis_order_tour_done', 'true');
  }

  private checkAndStartTour() {
    const done = localStorage.getItem('nenis_order_tour_done');
    if (!done && this.order() && this.isUnboxed()) {
      setTimeout(() => {
        if (!this.tourActive()) {
          this.startTour();
        }
      }, 800);
    }
  }

  private updateHole(forceTabSwitch = true) {
    if (!this.tourActive()) return;

    requestAnimationFrame(() => {
      const steps = this.dynamicTourSteps();
      const step = steps[this.currentTourStep()];
      if (!step) return;

      if (forceTabSwitch && step.tab && this.activeTab() !== step.tab) {
        this.activeTab.set(step.tab);
        setTimeout(() => this.updateHole(false), 300);
        return;
      }

      const el = document.querySelector(step.target) as HTMLElement;

      if (el) {
        const calculateCoordinates = () => {
          const rect = el.getBoundingClientRect();

          if (rect.width === 0 && rect.height === 0) {
            setTimeout(() => this.updateHole(false), 200);
            return;
          }

          this.tourPlacement.set(rect.top > window.innerHeight / 2 ? 'top' : 'bottom');
          this.tourHole.set({
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            radius: 24
          });
        };

        const rect = el.getBoundingClientRect();
        if (rect.top < 100 || rect.bottom > window.innerHeight - 100) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(calculateCoordinates, 600);
        } else {
          calculateCoordinates();
        }
      } else if (forceTabSwitch) {
        setTimeout(() => this.updateHole(false), 500);
      }
    });
  }

  // Loyalty points
  regiPuntos = computed(() => {
    const o = this.order();
    if (!o) return 0;
    return o.clientPoints ?? Math.floor((o.total || 0) / 10);
  });

  // Countdown State
  countdownText = signal<string>('');
  private countdownInterval: any;

  // Map state
  private mapInitialized = false;
  private map: any;
  private routePolyline: any;
  private driverMarker: any;
  private geofenceCircle: any;
  private geofenceTriggered = false;

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private signalr: SignalRService,
    private toast: ToastService,
    private push: PushNotificationService,
    public pwaInstall: PwaInstallService,
    private auth: AuthService,
    private sanitizer: DomSanitizer
  ) { }

  /** Limpia y sanitiza el SVG de la firma para poder renderizarlo con [innerHTML]. */
  sanitizeSvg(svg: string): SafeHtml {
    if (!svg) return '';
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  ngOnInit() {
    this.accessToken = this.route.snapshot.paramMap.get('token') || '';
    this.orderToken.set(this.accessToken);
    if (!this.accessToken) {
      this.notFound.set(true);
      this.loading.set(false);
      return;
    }

    this.loadOrder(true);
    this.initSignalR(this.accessToken);
    void this.checkPushState();
  }

  ngAfterViewInit() {
    this.initHeartbeat();
    this.initTiltListener();
  }

  // --- BUTTON INTERACTIONS ---
  private heartbeatInterval: any;
  private initHeartbeat() {
    this.heartbeatInterval = setInterval(() => {
      const btn = document.getElementById('btn-heart-icon');
      if (btn) {
        gsap.to(btn, { scale: 1.25, duration: 0.12, yoyo: true, repeat: 1, ease: 'power2.inOut' });
      }
    }, 2000);
  }

  private initTiltListener() {
    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
      window.addEventListener('deviceorientation', (event) => {
        const gamma = event.gamma || 0;
        const beta = event.beta || 0;

        const hologram = document.getElementById('btn-hologram');
        if (hologram) {
          const moveX = (gamma / 90) * 100;
          const moveY = (beta / 90) * 100;
          gsap.to(hologram, {
            xPercent: moveX,
            yPercent: moveY,
            opacity: 0.5,
            duration: 0.5,
            ease: 'power2.out'
          });
        }
      });
    }
  }

  btnTouchStart() {
    gsap.to('#confirm-btn', { scale: 0.92, duration: 0.2, ease: 'power2.out' });
  }

  btnTouchEnd() {
    gsap.to('#confirm-btn', { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.3)' });
  }

  btnMouseMove(e: MouseEvent) {
    const btn = e.currentTarget as HTMLElement;
    const rect = btn.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const moveX = (x - centerX) * 0.15;
    const moveY = (y - centerY) * 0.3;

    gsap.to(btn, { x: moveX, y: moveY, duration: 0.3, ease: 'power2.out' });

    const hologram = document.getElementById('btn-hologram');
    if (hologram) {
      const hX = (x / rect.width) * 200 - 100;
      gsap.to(hologram, { xPercent: hX, opacity: 0.6, duration: 0.3 });
    }
  }

  btnMouseLeave() {
    gsap.to('#confirm-btn', { x: 0, y: 0, scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.3)' });
    gsap.to('#btn-hologram', { opacity: 0, xPercent: -100, duration: 0.5 });
  }

  private async checkPushState(): Promise<void> {
    if (this.pwaInstall.isIos() && !this.pwaInstall.isInstalled()) {
      this.pushState.set('ios-needs-pwa');
      return;
    }
    const perm = this.push.getPermissionState();
    if (perm === 'unsupported') {
      this.pushState.set('unsupported');
      return;
    }
    if (perm === 'denied') {
      this.pushState.set('denied');
      return;
    }
    if (perm === 'granted') {
      const subscribed = await this.push.isSubscribed();
      if (subscribed) {
        this.pushState.set('active');
        this.syncPushSubscriptionSilent();
        return;
      }
    }
    this.pushState.set('prompt');
  }

  private syncPushSubscriptionSilent(): void {
    if (!this.accessToken) return;
    this.push.subscribeToNotifications('client', { orderToken: this.accessToken }).catch(() => { /* silent */ });
    if (this.auth.isLoggedIn()) {
      this.push.subscribeToNotifications('buyer').catch(() => { /* silent */ });
    }
  }

  async enableNotifications(): Promise<void> {
    this.enablingPush.set(true);
    try {
      const granted = await this.push.requestPermission();
      if (!granted) {
        this.pushState.set(this.push.getPermissionState() === 'denied' ? 'denied' : 'prompt');
        this.showToast('No se activaron las notificaciones.');
        return;
      }
      await this.push.subscribeToNotifications('client', { orderToken: this.accessToken });
      if (this.auth.isLoggedIn()) {
        await this.push.subscribeToNotifications('buyer').catch(() => { /* optional */ });
      }
      this.pushState.set('active');
      this.showToast('¡Notificaciones activadas! Te avisaremos todo al instante.');
    } catch {
      this.showToast('No pudimos activar notificaciones en este navegador.');
    } finally {
      this.enablingPush.set(false);
    }
  }

  async installPwa(): Promise<void> {
    const res = await this.pwaInstall.install();
    if (res === 'accepted') {
      this.showToast('¡Neni\'s App instalada en tu celular!');
      void this.checkPushState();
    }
  }

  scrollToSection(elementId: string): void {
    const el = document.getElementById(elementId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  orderStatusBadge(status: string): string {
    switch (status) {
      case 'Pending': return 'Por confirmar';
      case 'Confirmed': return 'Confirmado';
      case 'Shipped': return 'Empacado';
      case 'InRoute': return 'En camino';
      case 'InTransit': return 'Llegando';
      case 'Delivered': return 'Entregado';
      case 'NotDelivered': return 'Reprogramar';
      case 'Postponed': return 'Pospuesto';
      case 'Canceled': return 'Cancelado';
      default: return status;
    }
  }

  orderStatusIcon(status: string): AppIconName {
    switch (status) {
      case 'Pending': return 'clock';
      case 'Confirmed': return 'check-circle';
      case 'Shipped': return 'package';
      case 'InRoute': return 'truck';
      case 'InTransit': return 'navigation';
      case 'Delivered': return 'party';
      case 'NotDelivered': return 'alert-triangle';
      case 'Postponed': return 'calendar';
      case 'Canceled': return 'x-circle';
      default: return 'package';
    }
  }

  openReportPaymentForm(): void {
    const o = this.order();
    this.reportAmount = o?.balanceDue > 0 ? Number(o.balanceDue) : null;
    this.showReportForm.set(true);
  }

  openReportPaymentFlow(): void {
    this.activeTab.set('payment');
    this.setPaymentTab('transfer');
    this.openReportPaymentForm();
    setTimeout(() => this.scrollToSection('payment-report-card'), 150);
  }

  onReportFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 8_000_000) {
      this.showToast('La imagen supera 8 MB. Elige una más ligera.');
      return;
    }
    this.reportFile = file;
    const reader = new FileReader();
    reader.onload = () => this.reportPreviewUrl.set(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);
  }

  clearReportFile(): void {
    this.reportFile = null;
    this.reportPreviewUrl.set(null);
  }

  submitPaymentReport(): void {
    const amount = Number(this.reportAmount || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      this.showToast('Escribe un monto válido mayor a $0.');
      return;
    }
    this.submittingReport.set(true);
    this.api.publicReportPayment(this.accessToken, {
      method: this.reportMethod,
      amount,
      reference: this.reportReference,
      notes: this.reportNotes,
      file: this.reportFile
    }).subscribe({
      next: (created) => {
        this.submittingReport.set(false);
        this.showReportForm.set(false);
        this.reportReference = '';
        this.reportNotes = '';
        this.clearReportFile();
        this.order.update(prev => prev
          ? { ...prev, paymentReports: [created, ...(prev.paymentReports || [])] }
          : null);
        this.fireConfetti('celebration');
        this.showToast('¡Aviso enviado! En cuanto lo validen se actualizará tu saldo.');
      },
      error: (err) => {
        this.submittingReport.set(false);
        this.showToast(err?.error?.message || 'No pudimos enviar tu aviso de pago.');
      }
    });
  }

  toggleRatingReason(reason: string): void {
    this.ratingReasons.update(list =>
      list.includes(reason) ? list.filter(r => r !== reason) : [...list, reason]
    );
  }

  submitRating(): void {
    const stars = this.ratingStars();
    if (stars < 1 || stars > 5) return;
    this.submittingRating.set(true);
    this.api.publicSubmitRating(this.accessToken, {
      stars,
      reasons: this.ratingReasons(),
      comment: this.ratingComment.trim() || undefined
    }).subscribe({
      next: (rating) => {
        this.submittingRating.set(false);
        this.order.update(prev => prev ? { ...prev, rating } : null);
        this.fireConfetti('celebration');
        this.showToast('¡Muchas gracias por tu calificación!');
      },
      error: (err) => {
        this.submittingRating.set(false);
        this.showToast(err?.error?.message || 'No pudimos guardar tu calificación.');
      }
    });
  }

  private initSignalR(token: string): void {
    this.signalr.connect().then(() => {
      this.signalr.joinOrder(token);
    });

    this.signalr.deliveryUpdate$.subscribe(() => {
      this.loadOrder();
      this.showToast('¡Tu pedido tiene una actualización!');
    });

    this.signalr.locationUpdate$.subscribe((loc: any) => {
      this.driverLocation.set(loc);
      const o = this.order();
      if (o && (o.status === 'InRoute' || o.status === 'InTransit') && o.deliveriesAhead === 0) {
        if (this.mapInitialized) {
          this.updateMap();
        } else if (o.clientLatitude || this.clientCoords()?.lat) {
          setTimeout(() => this.initMap(), 300);
        }
      }
    });

    this.signalr.clientChatUpdate$.subscribe((msg) => {
      this.chatMessages.update(msgs => {
        if (msgs.find(m => m.id === msg.id)) return msgs;
        return [...msgs, msg];
      });
      if (!this.isChatOpen()) {
        this.unreadMessages.set(true);
        this.showToast('Tienes un mensaje nuevo en el chat.');
      }
      this.scrollToBottomChat();
    });
  }

  greeting() {
    const hr = new Date().getHours();
    if (hr < 12) return '¡Buenos días';
    if (hr < 19) return '¡Buenas tardes';
    return '¡Buenas noches';
  }

  getStatusDetailMessage(status: string, deliveriesAhead: number): string {
    switch (status) {
      case 'Pending': return 'Tu vendedora ha registrado tu pedido y lo preparará muy pronto.';
      case 'Confirmed': return '¡Pedido confirmado! Tu tienda está preparando tus productos con mucho cariño.';
      case 'Shipped': return 'Tu paquete está armado en tienda y listo para salir.';
      case 'InRoute':
        if (deliveriesAhead > 0) {
          return `Tu pedido va en camino. El repartidor realiza ${deliveriesAhead} entregas antes que a ti.`;
        }
        return '¡Prepárate! Tu pedido es la siguiente entrega.';
      case 'InTransit': return '¡Prepárate! El repartidor va directo a tu domicilio.';
      case 'Delivered': return 'Tu pedido fue entregado con éxito, ¡muchas gracias por tu compra!';
      case 'NotDelivered': return 'No se logró entregar. Por favor contacta a tu vendedora.';
      case 'Canceled': return 'Este pedido ha sido cancelado.';
      default: return 'Estamos procesando tu pedido, pronto tendrás novedades.';
    }
  }

  ngOnDestroy() {
    if (this.toastTimeout) clearTimeout(this.toastTimeout);
    if (this.countdownInterval) clearInterval(this.countdownInterval);
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
    this.unmountCardForm();
  }

  loadOrder(isInitial = false) {
    this.api.publicGetOrder(this.accessToken).subscribe({
      next: (data) => {
        this.order.set(data);
        this.buildTimeline(data.status);
        this.loading.set(false);
        this.loadChat();

        const unboxedKey = `nenis_unboxed_${this.accessToken}`;
        if (!sessionStorage.getItem(unboxedKey) && data.status !== 'Delivered') {
          this.isUnboxed.set(false);
        } else {
          this.isUnboxed.set(true);
        }

        if (isInitial && this.isUnboxed()) {
          setTimeout(() => {
            this.animateTicketReveal();
            if (data.status === 'Delivered') this.fireConfetti('unboxing');
            this.checkAndStartTour();
          }, 500);
        }

        if (isInitial) {
          this.activeTab.set('details');
        }

        if (data.expiresAt) {
          if (!data.scheduledDeliveryDate) {
            const date = new Date(data.expiresAt);
            date.setDate(date.getDate() - 1);
            data.scheduledDeliveryDate = date.toISOString();
          }
          this.startCountdown(data.expiresAt);
        }

        if ((data.status === 'InRoute' || data.status === 'InTransit') && data.deliveriesAhead === 0) {
          if (data.clientLatitude || this.clientCoords()?.lat) {
            setTimeout(() => this.initMap(), 300);
          }
          this.geofenceTriggered = false;
        }
      },
      error: (err) => {
        this.loading.set(false);
        if (err.status === 410) {
          this.expired.set(true);
        } else {
          this.notFound.set(true);
        }
      }
    });
  }

  loadChat() {
    this.api.publicGetChat(this.accessToken).subscribe(msgs => {
      this.chatMessages.set(msgs);
      this.scrollToBottomChat();
    });
  }

  sendChatMessage() {
    if (!this.newChatMessage.trim() || this.sendingChat()) return;
    this.sendingChat.set(true);
    this.api.publicSendChatMessage(this.accessToken, this.newChatMessage).subscribe({
      next: (msg) => {
        this.chatMessages.update(msgs => {
          if (msgs.find(m => m.id === msg.id)) return msgs;
          return [...msgs, msg];
        });
        this.newChatMessage = '';
        this.sendingChat.set(false);
        this.scrollToBottomChat();
      },
      error: () => {
        this.sendingChat.set(false);
        this.showToast('No se pudo enviar el mensaje.');
      }
    });
  }

  scrollToBottomChat() {
    setTimeout(() => {
      const box = document.getElementById('modal-chat-box');
      if (box) {
        box.scrollTop = box.scrollHeight;
      }
    }, 100);
  }

  confirmOrder(event?: MouseEvent | TouchEvent) {
    let originX = 0.5;
    let originY = 0.5;

    if (event) {
      const btn = (event.currentTarget as HTMLElement);
      if (btn) {
        const rect = btn.getBoundingClientRect();
        originX = (rect.left + rect.width / 2) / window.innerWidth;
        originY = (rect.top + rect.height / 2) / window.innerHeight;
      }
    }

    if (!confirm('¿Segura que deseas confirmar tu pedido?')) {
      return;
    }

    const tl = gsap.timeline();
    tl.to('#confirm-btn', { scale: 1.06, duration: 0.1, yoyo: true, repeat: 1 });
    tl.to('#btn-heart-icon', { rotation: 20, scale: 1.4, duration: 0.2, yoyo: true, repeat: 1 });

    this.api.publicConfirmOrder(this.accessToken).subscribe({
      next: (res) => {
        this.fireHearts(originX, originY);
        this.showToast(res.message || '¡Pedido confirmado!');

        gsap.to('#confirm-card', {
          opacity: 0,
          y: 50,
          scale: 0.9,
          duration: 0.5,
          delay: 0.5,
          onComplete: () => this.loadOrder()
        });
      },
      error: (err) => {
        this.showToast(err.error?.message || 'Error al confirmar');
        gsap.to('#confirm-btn', { x: -10, duration: 0.1, repeat: 3, yoyo: true });
      }
    });
  }

  private fireHearts(x: number, y: number) {
    const heart = confetti.shapeFromPath({ path: HEART_CONFETTI_PATH });

    const defaults = {
      spread: 90,
      ticks: 100,
      gravity: 0.6,
      decay: 0.94,
      startVelocity: 30,
      colors: ['#f472b6', '#ec4899', '#fb7185', '#c084fc'],
      shapes: [heart, 'star' as const],
      origin: { x, y }
    };

    confetti({ ...defaults, particleCount: 40 });
    confetti({ ...defaults, particleCount: 20, flat: true });

    setTimeout(() => {
      confetti({ ...defaults, particleCount: 20, spread: 120, startVelocity: 45 });
    }, 100);
  }

  buildTimeline(status: string) {
    const o = this.order();
    if (!o) return;

    const states = ['Pending', 'Confirmed', 'Shipped', 'InRoute', 'InTransit', 'Delivered'];

    if (status === 'Canceled') {
      this.timelineSteps.set([
        { label: 'Pedido Cancelado', date: new Date(), done: false, active: true, icon: 'x-circle' }
      ]);
      return;
    }

    if (status === 'NotDelivered') {
      this.timelineSteps.set([
        { label: 'Pedido Realizado', date: new Date(o.createdAt), done: true, active: false, icon: 'file-text' },
        { label: 'Entrega Fallida', date: new Date(), done: false, active: true, icon: 'x-circle' }
      ]);
      return;
    }

    let currentIdx = states.indexOf(status);
    if (currentIdx === -1) currentIdx = 0;
    if (status === 'InTransit') currentIdx = 3;

    const newSteps: { label: string, date: Date | null, done: boolean, active: boolean, icon: AppIconName }[] = [
      {
        label: ORDER_STATUS_LABELS[0],
        date: new Date(o.createdAt),
        done: currentIdx > 0,
        active: currentIdx === 0,
        icon: 'clock'
      },
      {
        label: ORDER_STATUS_LABELS[6],
        date: currentIdx >= 1 ? new Date() : null,
        done: currentIdx > 1,
        active: currentIdx === 1,
        icon: 'check-circle'
      },
      {
        label: ORDER_STATUS_LABELS[7],
        date: currentIdx >= 2 ? new Date() : null,
        done: currentIdx > 2,
        active: currentIdx === 2,
        icon: 'package'
      },
      {
        label: ORDER_STATUS_LABELS[1],
        date: currentIdx >= 3 ? new Date() : null,
        done: currentIdx > 3 || status === 'InTransit',
        active: currentIdx === 3 || status === 'InTransit',
        icon: 'truck'
      },
      {
        label: ORDER_STATUS_LABELS[2],
        date: currentIdx >= 5 ? new Date() : null,
        done: currentIdx === 5,
        active: currentIdx === 5,
        icon: 'party'
      }
    ];

    this.timelineSteps.set(newSteps);
  }

  private geocodeClientAddress(address: string): void {
    if (typeof (window as any).google === 'undefined') {
      setTimeout(() => this.geocodeClientAddress(address), 500);
      return;
    }
    const raw = address.trim();
    const full = raw.toLowerCase().includes('nuevo laredo')
      ? `${raw}, Tamaulipas, México`
      : `${raw}, Nuevo Laredo, Tamaulipas, México`;
    const geocoder = new (window as any).google.maps.Geocoder();
    geocoder.geocode({ address: full, region: 'mx' }, (results: any, status: string) => {
      if (status === 'OK' && results?.[0]) {
        this.clientCoords.set({
          lat: results[0].geometry.location.lat(),
          lng: results[0].geometry.location.lng()
        });
        if (!this.mapInitialized) {
          setTimeout(() => this.initMap(), 300);
        }
      } else {
        console.warn(`[OrderView] Geocode failed for "${raw}":`, status);
      }
    });
  }

  // --- LIVE MAP & ETA LOGIC ---
  private initMap() {
    if (this.mapInitialized) return;
    if (typeof (window as any).google === 'undefined') return;
    const el = document.getElementById('client-live-map');
    if (!el) return;

    this.map = new (window as any).google.maps.Map(el, {
      zoom: 15,
      disableDefaultUI: true,
      gestureHandling: 'greedy',
      styles: this.getCoquetteMapStyles()
    });

    this.mapInitialized = true;
    this.updateMap();
  }

  private updateMap() {
    if (!this.mapInitialized || !this.map) return;
    const o = this.order();
    const loc = this.driverLocation();
    const coords = this.clientCoords();

    const clientLat = o?.clientLatitude || coords?.lat;
    const clientLng = o?.clientLongitude || coords?.lng;

    if (!o || !clientLat || !clientLng || o.deliveriesAhead !== 0) return;

    const dest = new (window as any).google.maps.LatLng(clientLat, clientLng);

    if (!loc || !loc.latitude) {
      if (!this.geofenceCircle) {
        new (window as any).google.maps.Marker({
          position: dest, map: this.map,
          icon: { path: 'M24 0c-13.255 0-24 10.745-24 24s24 24 24 24 24-10.745 24-24-10.745-24-24-24zm0 35c-6.075 0-11-4.925-11-11s4.925-11 11-11 11 4.925 11 11-4.925 11-11 11z', fillColor: '#ec4899', fillOpacity: 1, strokeColor: 'white', strokeWeight: 1, scale: 0.6, anchor: new (window as any).google.maps.Point(24, 48) },
          zIndex: 10
        });
        this.map.panTo(dest);
        this.etaText.set('Calculando...');
      }
      return;
    }

    const origin = new (window as any).google.maps.LatLng(loc.latitude, loc.longitude);
    const distMeters = this.getHaversineDistance(loc.latitude, loc.longitude, clientLat, clientLng);

    if (!this.geofenceCircle) {
      this.geofenceCircle = new (window as any).google.maps.Circle({
        strokeColor: '#ec4899', strokeOpacity: 0.8, strokeWeight: 2,
        fillColor: '#fbcfe8', fillOpacity: 0.35,
        map: this.map, center: dest, radius: 300
      });
    }

    if (distMeters <= 300 && !this.geofenceTriggered) {
      this.geofenceTriggered = true;
      this.playArrivalSound();
      this.fireConfetti('celebration');
      this.showToast('¡Tu repartidor ha llegado a tu zona!');
    }

    let heading = 0;
    if (this.driverMarker) {
      const oldPos = this.driverMarker.getPosition();
      if (oldPos) {
        heading = this.getHeading(oldPos.lat(), oldPos.lng(), loc.latitude, loc.longitude);
      }
    }

    if (!this.driverMarker) {
      this.driverMarker = new (window as any).google.maps.Marker({
        position: origin,
        map: this.map,
        icon: {
          path: (window as any).google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 6,
          fillColor: '#3b82f6',
          fillOpacity: 1,
          strokeColor: 'white',
          strokeWeight: 2,
          rotation: heading
        },
        zIndex: 100
      });

      new (window as any).google.maps.Marker({
        position: dest,
        map: this.map,
        icon: {
          path: 'M24 0c-13.255 0-24 10.745-24 24s24 24 24 24 24-10.745 24-24-10.745-24-24-24zm0 35c-6.075 0-11-4.925-11-11s4.925-11 11-11 11 4.925 11 11-4.925 11-11 11z',
          fillColor: '#ec4899',
          fillOpacity: 1,
          strokeColor: 'white',
          strokeWeight: 1,
          scale: 0.6,
          anchor: new (window as any).google.maps.Point(24, 48)
        },
        zIndex: 10
      });
    } else {
      this.animateMarker(this.driverMarker, this.driverMarker.getPosition(), origin, heading);
    }

    this.etaText.set(this.formatApproxEta(distMeters));
    this.routePolyline?.setMap(null);
    this.routePolyline = new (window as any).google.maps.Polyline({
      path: [origin, dest],
      map: this.map,
      strokeColor: '#db2777',
      strokeWeight: 5,
      strokeOpacity: 0.8
    });

    const bounds = new (window as any).google.maps.LatLngBounds();
    bounds.extend(origin);
    bounds.extend(dest);
    this.map.fitBounds(bounds, { top: 30, bottom: 40, left: 20, right: 20 });
  }

  private getHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371e3;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private formatApproxEta(meters: number): string {
    const minutes = Math.max(1, Math.round((meters / 1000) / 25 * 60));
    return `${minutes} min aprox.`;
  }

  private getHeading(lat1: number, lng1: number, lat2: number, lng2: number): number {
    if (lat1 === lat2 && lng1 === lng2) return 0;
    const dLon = (lng2 - lng1) * Math.PI / 180;
    const lat1Rad = lat1 * Math.PI / 180;
    const lat2Rad = lat2 * Math.PI / 180;
    const y = Math.sin(dLon) * Math.cos(lat2Rad);
    const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }

  private animateMarker(marker: any, start: any, end: any, heading: number) {
    if (!start || !end) {
      marker.setPosition(end);
      return;
    }
    let startTime: number;
    const duration = 1500;

    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const currentLat = start.lat() + (end.lat() - start.lat()) * progress;
      const currentLng = start.lng() + (end.lng() - start.lng()) * progress;
      marker.setPosition(new (window as any).google.maps.LatLng(currentLat, currentLng));

      if (progress < 1) requestAnimationFrame(step);
    };

    const icon = marker.getIcon();
    if (heading !== 0) icon.rotation = heading;
    marker.setIcon(icon);
    requestAnimationFrame(step);
  }

  private playArrivalSound() {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(600, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1);

      gainNode.gain.setValueAtTime(0, ctx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.05);
      gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);

      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.5);

      setTimeout(() => {
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(800, ctx.currentTime);
        osc2.frequency.exponentialRampToValueAtTime(1600, ctx.currentTime + 0.1);

        gain2.gain.setValueAtTime(0, ctx.currentTime);
        gain2.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.05);
        gain2.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
        osc2.start(ctx.currentTime);
        osc2.stop(ctx.currentTime + 0.5);
      }, 200);
    } catch (e) { console.warn('Audio not supported', e); }
  }

  getQueueDots(o: any) {
    if (!o.totalDeliveries || !o.queuePosition) return [];

    const maxDots = Math.min(o.totalDeliveries, 10);
    const dots = [];
    const currentQueueGlobal = (o.totalDeliveries - (o.deliveriesAhead || 0)) - 1;

    for (let i = 1; i <= maxDots; i++) {
      const isYou = (i === o.queuePosition);
      const isCurrent = (i === currentQueueGlobal && !isYou);
      const isDone = (i < currentQueueGlobal && !isYou);
      dots.push({ you: isYou, current: isCurrent, done: isDone, idx: i });
    }
    return dots;
  }

  // ── MercadoPago Card Payment ──

  setPaymentTab(tab: 'cash' | 'transfer' | 'card') {
    if (this.paymentTab() === 'card' && tab !== 'card') {
      this.unmountCardForm();
      this.mpResult.set(null);
      this.mpReceipt.set(null);
    }
    this.paymentTab.set(tab);
    if (tab === 'card') {
      this.onCardTabSelected();
    }
  }

  private loadMpScript(): Promise<void> {
    return new Promise((resolve, reject) => {
      if ((window as any).MercadoPago) { resolve(); return; }
      const existing = document.getElementById('mp-sdk-script');
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('Script MP falló')));
        return;
      }
      const script = document.createElement('script');
      script.id = 'mp-sdk-script';
      script.src = 'https://sdk.mercadopago.com/js/v2';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('No se pudo cargar el SDK de Mercado Pago'));
      document.body.appendChild(script);
    });
  }

  private async onCardTabSelected() {
    const publicKey = this.order()?.mercadoPagoPublicKey;
    if (!publicKey) {
      this.paymentTab.set('transfer');
      this.showToast('Esta tienda no tiene pagos con tarjeta configurados.');
      return;
    }

    if (!this.mpSdkLoaded()) {
      try {
        await this.loadMpScript();
        this.mp = new (window as any).MercadoPago(publicKey, { locale: 'es-MX' });
        this.mpSdkLoaded.set(true);
      } catch (err) {
        console.error('[MP] Error al cargar SDK:', err);
        this.showToast('Error al cargar el formulario de pago.');
        return;
      }
    }
    setTimeout(() => this.mountCardForm(), 150);
  }

  private mountCardForm() {
    const o = this.order();
    if (!o || !this.mp || this.cardFormInstance) return;

    this.cardFormInstance = this.mp.cardForm({
      amount: String(o.balanceDue),
      iframe: true,
      form: {
        id: 'mp-card-form',
        cardNumber: { id: 'mp-cardNumber', placeholder: 'Número de tarjeta' },
        expirationDate: { id: 'mp-expirationDate', placeholder: 'MM/AA' },
        securityCode: { id: 'mp-securityCode', placeholder: 'CVV' },
        cardholderName: { id: 'mp-cardholderName', placeholder: 'Nombre en la tarjeta' },
        issuer: { id: 'mp-issuer', placeholder: 'Banco emisor' },
        installments: { id: 'mp-installments', placeholder: 'Cuotas' },
        cardholderEmail: { id: 'mp-cardholderEmail', placeholder: 'Email (para tu comprobante)' },
      },
      callbacks: {
        onFormMounted: (error: any) => {
          if (error) console.error('[MP] Form mount error:', error);
        },
        onSubmit: (event: Event) => {
          event.preventDefault();
          this.submitCardPayment();
        },
        onFetching: (_resource: string) => {
          this.mpFetching.set(true);
          return () => { this.mpFetching.set(false); };
        }
      }
    });
  }

  private unmountCardForm() {
    if (this.cardFormInstance) {
      this.cardFormInstance.unmount();
      this.cardFormInstance = null;
    }
  }

  private submitCardPayment() {
    if (!this.cardFormInstance) return;

    const data = this.cardFormInstance.getCardFormData();
    if (!data.token) {
      this.showToast('Completa los datos de tu tarjeta.');
      return;
    }

    this.mpProcessing.set(true);

    this.api.publicCardPayment(this.accessToken, {
      cardToken: data.token,
      paymentMethodId: data.paymentMethodId,
      issuerId: data.issuerId ?? null,
      installments: Number(data.installments) || 1
    }).subscribe({
      next: (result) => {
        this.mpProcessing.set(false);
        this.mpResult.set({ status: result.status, message: result.message });

        if (result.status === 'approved') {
          this.mpReceipt.set({
            amount: result.amount,
            date: new Date(),
            ref: result.paymentId ? `MP-${result.paymentId}` : '—'
          });
          this.fireConfetti('celebration');
          this.order.update(o => o
            ? { ...o, balanceDue: 0, amountPaid: o.total }
            : null);
        }
        this.unmountCardForm();
      },
      error: (err) => {
        this.mpProcessing.set(false);
        const msg = err?.error?.message || err?.message || `Error ${err?.status ?? ''}`;
        console.error('[MP] Error en pago con tarjeta:', err);
        this.mpResult.set({ status: 'error', message: msg || 'Error al procesar el pago. Intenta de nuevo.' });
        this.unmountCardForm();
      }
    });
  }

  retryCardPayment() {
    this.mpResult.set(null);
    this.mpReceipt.set(null);
    setTimeout(() => this.mountCardForm(), 150);
  }

  copyText(val: string) {
    if (!navigator.clipboard?.writeText) {
      this.showToast('No se pudo copiar. Mantén presionado el número para seleccionarlo.');
      return;
    }
    navigator.clipboard.writeText(val).then(() => {
      this.showToast('Cuenta copiada al portapapeles.');
    }).catch(() => this.showToast('No se pudo copiar. Mantén presionado el número para seleccionarlo.'));
  }

  payoutNumberLabel(account: PublicPayoutAccountDto): string {
    switch (account.kind) {
      case 'clabe': return 'CLABE interbancaria';
      case 'debitCard': return 'Número de tarjeta';
      case 'phone': return 'Celular SPEI';
      default: return 'Número de cuenta';
    }
  }

  formatPayoutAccountNumber(account: PublicPayoutAccountDto): string {
    const digits = account.accountNumber.replace(/\D/g, '');
    if (account.kind === 'phone' && digits.length === 10) {
      return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
    }
    return digits.replace(/(.{4})/g, '$1 ').trim();
  }

  showToast(msg: string) {
    this.toastMessage.set(msg);
    this.toastVisible.set(true);
    if (this.toastTimeout) clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(() => this.toastVisible.set(false), 3000);
  }

  mapZoom(delta: number) {
    if (!this.map) return;
    const currentZoom = this.map.getZoom() || 15;
    this.map.setZoom(currentZoom + delta);
  }

  private getCoquetteMapStyles() {
    return [
      { 'featureType': 'water', 'elementType': 'geometry', 'stylers': [{ 'color': '#fbcfe8' }] },
      { 'featureType': 'landscape', 'elementType': 'geometry', 'stylers': [{ 'color': '#ffffff' }] },
      { 'featureType': 'road', 'elementType': 'geometry', 'stylers': [{ 'color': '#fdeff4' }] },
      { 'featureType': 'poi', 'stylers': [{ 'visibility': 'off' }] },
      { 'featureType': 'transit', 'stylers': [{ 'visibility': 'off' }] },
      { 'featureType': 'administrative', 'elementType': 'labels.text.fill', 'stylers': [{ 'color': '#be185d' }] },
      { 'featureType': 'road', 'elementType': 'labels.text.fill', 'stylers': [{ 'color': '#db2777' }] }
    ];
  }

  // --- CELEBRATION (CANVAS-CONFETTI) ---
  fireConfetti(type: 'unboxing' | 'celebration' | 'surprise' = 'celebration') {
    const heart = confetti.shapeFromPath({ path: HEART_CONFETTI_PATH });

    const commonConfig = {
      spread: 70,
      startVelocity: 30,
      ticks: 200,
      gravity: 0.8,
      decay: 0.94,
      colors: ['#f472b6', '#fb7185', '#c084fc', '#fbcfe8', '#ffffff']
    };

    switch (type) {
      case 'unboxing':
        confetti({
          ...commonConfig,
          particleCount: 80,
          origin: { y: 0.6 },
          shapes: [heart, 'star', 'circle'],
          scalar: 1.2
        });
        setTimeout(() => {
          confetti({ ...commonConfig, particleCount: 40, angle: 60, origin: { x: 0, y: 0.8 }, shapes: ['star'] });
          confetti({ ...commonConfig, particleCount: 40, angle: 120, origin: { x: 1, y: 0.8 }, shapes: ['star'] });
        }, 200);
        break;

      case 'surprise': {
        const duration = 3 * 1000;
        const animationEnd = Date.now() + duration;
        const frame = () => {
          confetti({
            particleCount: 2,
            angle: 60,
            spread: 55,
            origin: { x: 0 },
            colors: ['#f472b6', '#c084fc']
          });
          confetti({
            particleCount: 2,
            angle: 120,
            spread: 55,
            origin: { x: 1 },
            colors: ['#f472b6', '#c084fc']
          });

          if (Date.now() < animationEnd) {
            requestAnimationFrame(frame);
          }
        };
        frame();
        break;
      }

      default:
        confetti({
          ...commonConfig,
          particleCount: 100,
          origin: { y: 0.7 },
          shapes: [heart, 'star', 'circle'],
          scalar: 1.1
        });
        break;
    }
  }

  // --- GSAP UNBOXING SEQUENCE ---
  openBox() {
    const o = this.order();
    if (!o) return;

    if (o.status === 'Pending' || o.status === 'Postponed') {
      this.api.publicConfirmOrder(this.accessToken).subscribe({
        next: (res) => {
          this.showToast(res.message || '¡Pedido confirmado!');
          this.order.update(prev => prev ? { ...prev, status: 'Confirmed' } : null);
          this.buildTimeline('Confirmed');
        },
        error: (err) => {
          console.error('[AutoConfirm] Error al confirmar pedido al abrir regalo:', err);
        }
      });
    }

    const tl = gsap.timeline({
      onComplete: () => {
        this.isUnboxed.set(true);
        sessionStorage.setItem(`nenis_unboxed_${this.accessToken}`, 'true');
        setTimeout(() => {
          this.animateTicketReveal();
          this.checkAndStartTour();
        }, 50);
      }
    });

    tl.to('#gift-emoji', { duration: 0.1, x: -10, repeat: 5, yoyo: true, ease: 'power1.inOut' });
    tl.to('#gift-glow', { duration: 0.5, opacity: 1, scale: 2, ease: 'back.out(2)' }, 0);
    tl.to('#gift-text-container', { duration: 0.3, opacity: 0, scale: 0.8, ease: 'power2.in' }, 0);

    tl.to('#gift-emoji', {
      duration: 0.4,
      scale: 3,
      opacity: 0,
      ease: 'expo.out',
      onStart: () => {
        this.fireConfetti('unboxing');
        this.playArrivalSound();
      }
    });

    tl.to('#unboxing-overlay', {
      duration: 0.8,
      autoAlpha: 0,
      y: -100,
      ease: 'power4.inOut'
    }, '-=0.2');
  }

  private animateTicketReveal() {
    const items = document.querySelectorAll('.order-item');
    const line = document.querySelector('#ticket-line');
    const totals = document.querySelector('#ticket-totals');

    if (!items.length || !line || !totals) return;

    const tl = gsap.timeline();

    tl.fromTo(items,
      { opacity: 0, x: -20, scale: 0.9 },
      { opacity: 1, x: 0, scale: 1, duration: 0.5, stagger: 0.1, ease: 'back.out(1.7)' }
    );

    tl.fromTo(line,
      { scaleX: 0, opacity: 0 },
      { scaleX: 1, opacity: 1, duration: 0.8, ease: 'expo.out' },
      '-=0.3'
    );

    tl.fromTo(totals,
      { opacity: 0, y: 20 },
      { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' },
      '-=0.4'
    );
  }

  revealSurprise() {
    this.fireConfetti('surprise');
    this.showSurprise.set(true);
  }

  startEditingInstructions() {
    this.localInstructions = this.order()?.deliveryInstructions || '';
    this.isEditingInstructions.set(true);
  }

  saveInstructions() {
    if (!this.accessToken) return;
    this.savingInstructions.set(true);

    this.api.publicUpdateInstructions(this.accessToken, this.localInstructions).subscribe({
      next: () => {
        this.order.update(prev => prev ? { ...prev, deliveryInstructions: this.localInstructions } : null);
        this.isEditingInstructions.set(false);
        this.savingInstructions.set(false);
        this.showToast('Instrucciones guardadas.');
      },
      error: () => {
        this.savingInstructions.set(false);
        this.showToast('Error al guardar instrucciones.');
      }
    });
  }

  private startCountdown(expiresAt: string) {
    if (this.countdownInterval) clearInterval(this.countdownInterval);

    const targetDate = new Date(expiresAt).getTime();

    const update = () => {
      const now = new Date().getTime();
      const distance = targetDate - now;

      if (distance < 0) {
        this.countdownText.set('¡Llegó el gran día!');
        clearInterval(this.countdownInterval);
        return;
      }

      const days = Math.floor(distance / (1000 * 60 * 60 * 24));
      const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((distance % (1000 * 60)) / 1000);

      let text = '';
      if (days > 0) text += `${days}d `;
      text += `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

      this.countdownText.set(text);
    };

    update();
    this.countdownInterval = setInterval(update, 1000);
  }
}
