import {
    ChangeDetectionStrategy,
    Component,
    OnInit,
    computed,
    inject,
    signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { PwaInstallService } from '../../core/services/pwa-install.service';
import { PushNotificationService } from '../../core/services/push-notification.service';
import { ToastService } from '../../core/services/toast.service';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../shared/components/app-icon/app-icon.registry';
import {
    BuyerHomeDto,
    BuyerNotificationDto,
    BuyerOrderDto,
    ClientClaimCandidateDto,
} from '../../core/models';

const CURRENT_LEGAL_VERSION = '2026-08-17';

interface OrderTeaser {
    businessName: string;
    businessLogoUrl?: string | null;
    clientName: string;
    total: number;
    itemsCount: number;
    status: string;
    statusLabel: string;
    scheduledDeliveryDate?: string | null;
    isExpired: boolean;
    clientPhone?: string | null;
}

@Component({
    selector: 'app-buyer-portal',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink, AppIconComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    styleUrl: './buyer-portal.component.css',
    template: `
<div class="buyer-shell">
  <div class="buyer-container">

    <!-- Header -->
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div class="inline-flex items-center gap-3">
        <img src="assets/brand/nenis-logo.png" alt="Neni's App" class="brand-logo" />
        <div>
          <span class="block text-[10px] font-extrabold tracking-[0.14em] text-pink-600">MIS COMPRAS · MULTI-TIENDA</span>
          <h1 class="brand-title inline-flex items-center gap-1.5">
            @if (isLoggedIn() && home(); as h) {
              <span>¡Hola, {{ h.displayName }}!</span>
              <app-icon name="heart" [size]="20" [filled]="true" class="text-pink-500" />
            } @else {
              <span>Todas tus compras en un lugar</span>
              <app-icon name="shopping-bag" [size]="20" class="text-pink-600" />
            }
          </h1>
        </div>
      </div>

      @if (isLoggedIn()) {
        <div class="inline-flex items-center gap-2">
          @if (auth.hasOwnerMembership()) {
            <a routerLink="/admin" class="pill-btn pill-soft">
              <app-icon name="store" [size]="15" />
              <span>Panel vendedora</span>
            </a>
          }
          <button type="button" class="pill-btn pill-ghost" (click)="logout()">
            <app-icon name="log-out" [size]="15" />
            <span>Salir</span>
          </button>
        </div>
      }
    </header>

    <!-- ═══════════════ UNAUTHENTICATED VIEW ═══════════════ -->
    @if (!isLoggedIn()) {
      <section class="flex flex-col gap-3.5">
        <!-- Teaser preview when arriving from an order link -->
        @if (teaser(); as t) {
          <article class="bp-card teaser-card">
            <div class="flex items-center gap-3 mb-3">
              @if (t.businessLogoUrl) {
                <img [src]="t.businessLogoUrl" [alt]="t.businessName" class="store-avatar-img" />
              } @else {
                <div class="store-avatar-fallback">{{ storeInitial(t.businessName) }}</div>
              }
              <div>
                <p class="text-[11px] font-extrabold uppercase tracking-wider text-pink-600">Pedido listo para guardar</p>
                <h2 class="mt-0.5 text-lg font-black text-[#5a2645]">{{ t.businessName }}</h2>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-3 rounded-2xl border border-pink-100 bg-white px-3.5 py-2.5 text-[13px] font-bold text-pink-900">
              <span class="inline-flex items-center gap-1.5">
                <app-icon name="user" [size]="14" class="text-pink-500" />
                <span>{{ t.clientName }}</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <app-icon name="shopping-bag" [size]="14" class="text-pink-500" />
                <span>{{ t.itemsCount }} artículo{{ t.itemsCount === 1 ? '' : 's' }}</span>
              </span>
              <span class="ml-auto text-base font-black text-pink-600">{{ t.total | currency:'MXN':'symbol-narrow' }}</span>
            </div>
            <p class="mt-3 mb-1.5 text-[13px] leading-relaxed text-[#5a2645]">
              Inicia sesión o crea tu cuenta en segundos para guardar este pedido, enlazar tus otras tiendas que usen Neni's App y activar tus notificaciones.
            </p>
            @if (claimToken()) {
              <a [routerLink]="['/pedido', claimToken()]" class="inline-flex min-h-11 items-center gap-1.5 text-xs font-extrabold text-pink-700 underline">
                <app-icon name="arrow-left" [size]="14" />
                <span>Volver a ver este pedido sin cuenta</span>
              </a>
            }
          </article>
        }

        <!-- Value prop + PWA highlight -->
        <article class="bp-card">
          <div class="mb-2 inline-flex items-center gap-1.5 rounded-full bg-pink-100 px-3 py-1 text-[11px] font-black tracking-wider text-pink-700">
            <app-icon name="sparkles" [size]="12" />
            <span>GRATIS PARA CLIENTAS</span>
          </div>
          <h2 class="mb-1.5 text-lg font-black text-pink-900">Instala Neni's App y lleva el control de todas tus compras</h2>
          <p class="mb-3.5 text-sm leading-relaxed text-[#5a2645]">
            No importa con cuántas vendedoras compres: si usan <strong>Neni's App</strong>, aquí ves todos tus pedidos, saldos, entregas en vivo y puntos juntos.
          </p>
          <ul class="m-0 flex list-none flex-col gap-3 p-0 text-[13px]">
            <li class="flex items-start gap-3">
              <span class="icon-tile icon-tile-sm"><app-icon name="store" [size]="17" /></span>
              <div><strong class="block font-extrabold text-[#5a2645]">Todas tus vendedoras en una sola app</strong><small class="text-[#93627e]">Tus pedidos, comprobantes y puntos organizados por tienda.</small></div>
            </li>
            <li class="flex items-start gap-3">
              <span class="icon-tile icon-tile-sm icon-tile-violet"><app-icon name="bell" [size]="17" /></span>
              <div><strong class="block font-extrabold text-[#5a2645]">Notificaciones en tiempo real</strong><small class="text-[#93627e]">Entérate cuando confirmen tu pago, armen tu paquete o el repartidor vaya en camino.</small></div>
            </li>
            <li class="flex items-start gap-3">
              <span class="icon-tile icon-tile-sm icon-tile-rose"><app-icon name="smartphone" [size]="17" /></span>
              <div><strong class="block font-extrabold text-[#5a2645]">Se instala directo desde tu navegador</strong><small class="text-[#93627e]">Sin descargar de Play Store ni App Store y sin ocupar espacio.</small></div>
            </li>
          </ul>

          @if (pwaInstall.canInstall()) {
            <button type="button" class="cta-primary mt-4" (click)="installPwa()">
              <app-icon name="smartphone" [size]="17" />
              <span>Instalar Neni's App en mi celular</span>
            </button>
          } @else if (pwaInstall.isInstalled()) {
            <div class="mt-3.5 flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-extrabold text-emerald-800">
              <app-icon name="check-circle" [size]="16" />
              <span>Ya estás usando Neni's App instalada</span>
            </div>
          }
        </article>

        <!-- Auth form card -->
        <article class="bp-card">
          <div class="auth-tabs" role="tablist">
            <button type="button" role="tab" [attr.aria-selected]="authMode() === 'register'"
                    class="auth-tab" [class.active]="authMode() === 'register'"
                    (click)="setAuthMode('register')">
              Crear mi cuenta
            </button>
            <button type="button" role="tab" [attr.aria-selected]="authMode() === 'login'"
                    class="auth-tab" [class.active]="authMode() === 'login'"
                    (click)="setAuthMode('login')">
              Ya tengo cuenta
            </button>
          </div>

          <form class="flex flex-col gap-3.5" (ngSubmit)="submitAuth()">
            @if (authMode() === 'register') {
              <div class="field">
                <label for="buyer-name">Tu nombre</label>
                <input id="buyer-name" type="text" [(ngModel)]="name" name="name"
                       placeholder="Ej. Ana López" autocomplete="name" required maxlength="150" />
              </div>
            }

            <div class="field">
              <label for="buyer-phone">Tu celular (10 dígitos)</label>
              <input id="buyer-phone" type="tel" inputmode="tel" [(ngModel)]="phone" name="phone"
                     placeholder="Ej. 8671234567" autocomplete="tel-national" required maxlength="20" />
              <small class="text-xs text-[#93627e]">
                Usamos tu teléfono para encontrar automáticamente tus pedidos con todas las vendedoras que usan Neni's App.
              </small>
            </div>

            <div class="field">
              <label for="buyer-pass">Contraseña</label>
              <div class="pass-wrap">
                <input id="buyer-pass" [type]="showPassword() ? 'text' : 'password'"
                       [(ngModel)]="password" name="password"
                       [placeholder]="authMode() === 'register' ? 'Mínimo 8 caracteres' : 'Tu contraseña'"
                       [autocomplete]="authMode() === 'register' ? 'new-password' : 'current-password'"
                       required maxlength="128" />
                <button type="button" class="pass-toggle" (click)="showPassword.set(!showPassword())">
                  <app-icon [name]="showPassword() ? 'eye-off' : 'eye'" [size]="15" />
                  <span>{{ showPassword() ? 'Ocultar' : 'Ver' }}</span>
                </button>
              </div>
            </div>

            @if (authMode() === 'register') {
              <div class="field">
                <label for="buyer-pass2">Confirmar contraseña</label>
                <input id="buyer-pass2" [type]="showPassword() ? 'text' : 'password'"
                       [(ngModel)]="confirmPassword" name="confirmPassword"
                       placeholder="Escríbela otra vez" autocomplete="new-password" required maxlength="128" />
              </div>

              <label class="consent-row">
                <input type="checkbox" [(ngModel)]="acceptedLegal" name="acceptedLegal" />
                <span>
                  Acepto los <a href="https://nenisapp.com/terms.html" target="_blank" rel="noopener" class="font-extrabold text-pink-600">Términos</a>
                  y el <a href="https://nenisapp.com/privacy.html" target="_blank" rel="noopener" class="font-extrabold text-pink-600">Aviso de privacidad</a>.
                </span>
              </label>
            }

            @if (authError()) {
              <div class="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] font-bold text-rose-700" role="alert">
                <app-icon name="alert-triangle" [size]="16" />
                <span>{{ authError() }}</span>
              </div>
            }

            <button type="submit" class="cta-primary min-h-[50px]" [disabled]="authLoading()">
              @if (authLoading()) {
                <span>Entrando...</span>
              } @else if (authMode() === 'register') {
                <app-icon name="sparkles" [size]="17" />
                <span>Crear cuenta y ver mis compras</span>
              } @else {
                <app-icon name="shopping-bag" [size]="17" />
                <span>Entrar a mis compras</span>
              }
            </button>
          </form>

          <p class="mt-3.5 text-center text-xs text-pink-900">
            ¿Eres vendedora y quieres administrar tu tienda?
            <a routerLink="/login" class="inline-flex items-center gap-1 font-extrabold text-pink-600">
              <span>Inicia sesión aquí</span>
              <app-icon name="arrow-right" [size]="13" />
            </a>
          </p>
        </article>
      </section>
    } @else {
      <!-- ═══════════════ AUTHENTICATED BUYER DASHBOARD ═══════════════ -->

      <!-- Quick KPI / Points + Action Strip -->
      <section class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <!-- PWA Install Card -->
        @if (!pwaInstall.isInstalled()) {
          <article class="bp-card promo-install flex flex-col justify-between gap-3">
            <div class="flex items-start gap-3">
              <span class="icon-tile"><app-icon name="smartphone" [size]="20" /></span>
              <div>
                <h3 class="text-sm font-black text-[#5a2645]">Instala Neni's App en tu celular</h3>
                <p class="mt-1 text-xs leading-relaxed text-[#93627e]">Abre todas tus compras con un toque y recibe notificaciones como app nativa.</p>
              </div>
            </div>
            @if (pwaInstall.canInstall()) {
              <button type="button" class="promo-btn promo-btn-pink" (click)="installPwa()">
                <app-icon name="download" [size]="16" />
                <span>Instalar ahora</span>
              </button>
            } @else {
              <button type="button" class="promo-btn promo-btn-outline" (click)="showInstallGuide.set(!showInstallGuide())">
                <app-icon [name]="showInstallGuide() ? 'chevron-up' : 'smartphone'" [size]="16" />
                <span>{{ showInstallGuide() ? 'Ocultar pasos' : 'Ver cómo instalarla (2 pasos)' }}</span>
              </button>
            }
            @if (showInstallGuide()) {
              <div class="flex flex-col gap-1.5 rounded-2xl border border-dashed border-pink-400 bg-white p-3 text-xs leading-relaxed">
                @if (pwaInstall.isInAppBrowser()) {
                  <p><strong>1.</strong> Toca el menú de opciones arriba y elige <strong>"Abrir en Chrome"</strong> o <strong>"Abrir en Safari"</strong>.</p>
                  <p><strong>2.</strong> Ya en tu navegador, toca <strong>"Instalar app"</strong> o <strong>"Agregar a pantalla de inicio"</strong>.</p>
                } @else if (pwaInstall.isIos()) {
                  <p><strong>1.</strong> Toca el botón <strong>Compartir</strong> <app-icon name="share" [size]="13" /> en la barra inferior de Safari.</p>
                  <p><strong>2.</strong> Desliza y elige <strong>"Agregar a pantalla de inicio"</strong> <app-icon name="plus" [size]="13" /> y luego <strong>Agregar</strong>.</p>
                } @else {
                  <p><strong>1.</strong> Toca el menú de opciones en la esquina superior derecha de tu navegador.</p>
                  <p><strong>2.</strong> Elige <strong>"Instalar aplicación"</strong> o <strong>"Agregar a pantalla principal"</strong>.</p>
                }
              </div>
            }
          </article>
        }

        <!-- Push Notifications Card -->
        <article class="bp-card flex flex-col justify-between gap-3" [class.promo-push-active]="pushState() === 'active'" [class.promo-push]="pushState() !== 'active'">
          <div class="flex items-start gap-3">
            <span class="icon-tile" [class.icon-tile-emerald]="pushState() === 'active'" [class.icon-tile-violet]="pushState() !== 'active'">
              <app-icon [name]="pushState() === 'active' ? 'bell' : 'bell-off'" [size]="20" />
            </span>
            <div>
              @if (pushState() === 'active') {
                <h3 class="text-sm font-black text-[#5a2645]">Notificaciones activas</h3>
                <p class="mt-1 text-xs leading-relaxed text-[#93627e]">Te avisaremos de pagos confirmados y entregas de todas tus tiendas.</p>
              } @else if (pushState() === 'ios-needs-pwa') {
                <h3 class="text-sm font-black text-[#5a2645]">Activa tus notificaciones</h3>
                <p class="mt-1 text-xs leading-relaxed text-[#93627e]">En iPhone, primero agrega Neni's App a tu pantalla de inicio y ábrela desde ahí para activar avisos.</p>
              } @else if (pushState() === 'denied') {
                <h3 class="text-sm font-black text-[#5a2645]">Notificaciones bloqueadas</h3>
                <p class="mt-1 text-xs leading-relaxed text-[#93627e]">Permítelas desde los ajustes de tu navegador (icono de candado junto a la dirección) para recibir avisos.</p>
              } @else {
                <h3 class="text-sm font-black text-[#5a2645]">Activa tus notificaciones</h3>
                <p class="mt-1 text-xs leading-relaxed text-[#93627e]">Recibe avisos de tus pedidos, pagos confirmados y repartidor en camino de todas tus vendedoras.</p>
              }
            </div>
          </div>

          @if (pushState() === 'prompt' || pushState() === 'idle') {
            <button type="button" class="promo-btn promo-btn-pink" [disabled]="enablingPush()" (click)="enableBuyerPush()">
              <app-icon name="bell" [size]="16" />
              <span>{{ enablingPush() ? 'Activando...' : 'Activar notificaciones' }}</span>
            </button>
          } @else if (pushState() === 'active') {
            <span class="inline-flex self-start items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-black text-emerald-800">
              <app-icon name="check-circle" [size]="15" />
              <span>Conectado</span>
            </span>
          }
        </article>
      </section>

      <!-- Discovered Stores by Phone (Fan-out Claiming) -->
      @if (candidates().length > 0) {
        <section class="bp-card discover-card">
          <div class="mb-3 flex items-start gap-3">
            <span class="icon-tile icon-tile-amber"><app-icon name="sparkles" [size]="20" /></span>
            <div>
              <h2 class="text-sm font-black text-[#5a2645]">¡Encontramos compras tuyas en otras tiendas!</h2>
              <p class="mt-1 text-xs leading-relaxed text-[#93627e]">Con tu número de teléfono detectamos estas vendedoras que usan Neni's App. Toca para vincularlas a tu cuenta:</p>
            </div>
          </div>
          <div class="flex flex-col gap-2">
            @for (cand of candidates(); track cand.clientId) {
              <div class="flex items-center justify-between gap-3 rounded-2xl border border-pink-200 bg-white px-3.5 py-2.5">
                <div>
                  <strong class="block text-sm text-[#5a2645]">{{ cand.businessName }}</strong>
                  <span class="text-xs text-pink-800">Registrada como "{{ cand.clientName }}" · {{ cand.ordersCount }} pedido{{ cand.ordersCount === 1 ? '' : 's' }}</span>
                </div>
                <button type="button" class="btn-claim"
                        [disabled]="claimingId() === cand.clientId"
                        (click)="claimCandidate(cand)">
                  <app-icon name="link" [size]="14" />
                  <span>{{ claimingId() === cand.clientId ? 'Vinculando...' : 'Vincular' }}</span>
                </button>
              </div>
            }
          </div>
        </section>
      }

      <!-- Active Order Spotlight -->
      @if (home()?.activeOrder; as ao) {
        <section class="bp-card active-order-card">
          <div class="mb-2.5 flex items-start justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold">
              <span class="store-dot" [style.background]="ao.brandPrimaryColor || '#ec4899'"></span>
              {{ ao.businessName }}
            </span>
            <span class="status-pill">
              <app-icon [name]="statusIcon(ao.status)" [size]="13" />
              <span>{{ statusLabel(ao.status) }}</span>
            </span>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-[11px] font-extrabold uppercase tracking-wider opacity-90">Tu próximo pedido activo</p>
              <h3 class="mt-0.5 text-lg font-black">Pedido #{{ ao.orderNumber || ao.orderId }} · {{ ao.total | currency:'MXN':'symbol-narrow' }}</h3>
              @if (ao.scheduledDeliveryDate) {
                <p class="mt-1 inline-flex items-center gap-1.5 text-xs opacity-95">
                  <app-icon name="calendar" [size]="14" />
                  <span>Entrega: {{ ao.scheduledDeliveryDate | date:"EEEE d 'de' MMMM" }}</span>
                </p>
              }
            </div>
            @if (ao.accessToken) {
              <a [routerLink]="['/pedido', ao.accessToken]" class="cta-track">
                <span>Ver pedido y rastrear</span>
                <app-icon name="arrow-right" [size]="15" />
              </a>
            }
          </div>
        </section>
      }

      <!-- Summary Counters -->
      @if (home(); as h) {
        <section class="grid grid-cols-3 gap-2.5">
          <div class="rounded-2xl border border-pink-200/75 bg-white/92 px-2.5 py-3 text-center">
            <span class="inline-flex items-center justify-center text-lg font-black text-pink-900">{{ h.stores.length }}</span>
            <span class="mt-0.5 block text-[11px] font-bold text-[#93627e]">Tiendas vinculadas</span>
          </div>
          <div class="rounded-2xl border border-pink-200/75 bg-white/92 px-2.5 py-3 text-center">
            <span class="inline-flex items-center justify-center gap-1 text-lg font-black text-pink-900">
              <app-icon name="gem" [size]="17" class="text-violet-600" />
              <span>{{ h.totalPoints }}</span>
            </span>
            <span class="mt-0.5 block text-[11px] font-bold text-[#93627e]">Puntos acumulados</span>
          </div>
          <div class="rounded-2xl border border-pink-200/75 bg-white/92 px-2.5 py-3 text-center">
            <span class="inline-flex items-center justify-center text-lg font-black text-pink-900">{{ ordersTotal() }}</span>
            <span class="mt-0.5 block text-[11px] font-bold text-[#93627e]">Pedidos en vista</span>
          </div>
        </section>
      }

      <!-- Portal Navigation Tabs -->
      <nav class="portal-tabs" role="tablist">
        <button type="button" role="tab" class="portal-tab" [class.active]="activeTab() === 'orders'"
                (click)="activeTab.set('orders')">
          <app-icon name="shopping-bag" [size]="15" />
          <span>Mis Compras</span>
        </button>
        <button type="button" role="tab" class="portal-tab" [class.active]="activeTab() === 'stores'"
                (click)="activeTab.set('stores')">
          <app-icon name="store" [size]="15" />
          <span>Mis Tiendas ({{ home()?.stores?.length || 0 }})</span>
        </button>
        <button type="button" role="tab" class="portal-tab" [class.active]="activeTab() === 'notifications'"
                (click)="openNotificationsTab()">
          <app-icon name="bell" [size]="15" />
          <span>Avisos</span>
          @if (unreadCount() > 0) {
            <span class="unread-badge">{{ unreadCount() }}</span>
          }
        </button>
      </nav>

      <!-- TAB 1: ORDERS -->
      @if (activeTab() === 'orders') {
        <section>
          <div class="mb-3.5 flex flex-col gap-2">
            <div class="flex flex-wrap gap-2">
              <button type="button" class="filter-chip" [class.active]="orderFilter() === 'open'"
                      (click)="setOrderFilter('open')">En curso</button>
              <button type="button" class="filter-chip" [class.active]="orderFilter() === 'all'"
                      (click)="setOrderFilter('all')">Todos</button>
              <button type="button" class="filter-chip" [class.active]="orderFilter() === 'closed'"
                      (click)="setOrderFilter('closed')">Entregados / Cerrados</button>
            </div>

            @if ((home()?.stores?.length || 0) > 1) {
              <div class="flex gap-2 overflow-x-auto pb-1">
                <button type="button" class="store-pill" [class.active]="selectedBusinessId() === null"
                        (click)="setStoreFilter(null)">Todas las tiendas</button>
                @for (s of home()?.stores || []; track s.businessId) {
                  <button type="button" class="store-pill" [class.active]="selectedBusinessId() === s.businessId"
                          (click)="setStoreFilter(s.businessId)">
                    <span class="store-dot" [style.background]="s.brandPrimaryColor || '#ec4899'"></span>
                    {{ s.name }}
                  </button>
                }
              </div>
            }
          </div>

          @if (loadingOrders()) {
            <div class="empty-state">
              <div class="spinner"></div>
              <p class="text-sm text-[#5a2645]">Cargando tus compras...</p>
            </div>
          } @else if (orders().length === 0) {
            <div class="empty-state">
              <span class="icon-tile icon-tile-lg"><app-icon name="shopping-bag" [size]="28" /></span>
              <h3 class="mt-3 mb-1.5 text-base font-black text-pink-900">Aún no hay pedidos en este filtro</h3>
              <p class="mx-auto mb-3.5 max-w-md text-[13px] leading-relaxed">Cuando una vendedora que use Neni's App te comparta el enlace de tu pedido, toca <strong>"Guardar en Mis Compras"</strong> y aparecerá aquí automáticamente.</p>
              @if (orderFilter() !== 'all') {
                <button type="button" class="pill-btn pill-soft" (click)="setOrderFilter('all')">Ver todos mis pedidos</button>
              }
            </div>
          } @else {
            <div class="flex flex-col gap-3">
              @for (o of orders(); track o.orderId) {
                <article class="bp-card">
                  <div class="mb-2.5 flex items-start justify-between gap-2">
                    <div class="flex items-center gap-3">
                      @if (o.logoUrl) {
                        <img [src]="o.logoUrl" [alt]="o.businessName" class="store-avatar-sm" />
                      } @else {
                        <div class="store-avatar-sm-fallback" [style.background]="o.brandPrimaryColor || '#ec4899'">
                          {{ storeInitial(o.businessName) }}
                        </div>
                      }
                      <div>
                        <strong class="block text-[15px] font-black text-[#5a2645]">{{ o.businessName }}</strong>
                        <span class="block text-xs text-[#93627e]">Pedido #{{ o.orderNumber || o.orderId }} · {{ o.createdAt | date:'d MMM yyyy' }}</span>
                      </div>
                    </div>
                    <span class="status-pill" [attr.data-status]="o.status">
                      <app-icon [name]="statusIcon(o.status)" [size]="13" />
                      <span>{{ statusLabel(o.status) }}</span>
                    </span>
                  </div>

                  <div class="flex flex-wrap items-center gap-3 border-y border-dashed border-pink-200 py-2 text-[13px]">
                    <span class="inline-flex items-center gap-1.5">
                      <app-icon name="shopping-bag" [size]="14" class="text-pink-500" />
                      <span>{{ o.itemsCount }} artículo{{ o.itemsCount === 1 ? '' : 's' }}</span>
                    </span>
                    @if (o.scheduledDeliveryDate) {
                      <span class="inline-flex items-center gap-1.5">
                        <app-icon name="calendar" [size]="14" class="text-pink-500" />
                        <span>{{ o.scheduledDeliveryDate | date:'d MMM' }}</span>
                      </span>
                    }
                    <strong class="ml-auto text-base font-black text-pink-600">{{ o.total | currency:'MXN':'symbol-narrow' }}</strong>
                  </div>

                  @if (o.accessToken) {
                    <a [routerLink]="['/pedido', o.accessToken]" class="order-open-link">
                      <span>Abrir detalle, pagos y rastreo</span>
                      <app-icon name="arrow-right" [size]="14" />
                    </a>
                  }
                </article>
              }
            </div>

            @if (orders().length < ordersTotal()) {
              <div class="mt-4 text-center">
                <button type="button" class="pill-btn pill-soft" [disabled]="loadingMore()" (click)="loadMoreOrders()">
                  {{ loadingMore() ? 'Cargando...' : 'Cargar más pedidos' }}
                </button>
              </div>
            }
          }
        </section>
      }

      <!-- TAB 2: STORES -->
      @if (activeTab() === 'stores') {
        <section>
          @if ((home()?.stores?.length || 0) === 0) {
            <div class="empty-state">
              <span class="icon-tile icon-tile-lg"><app-icon name="store" [size]="28" /></span>
              <h3 class="mt-3 mb-1.5 text-base font-black text-pink-900">Todavía no tienes tiendas vinculadas</h3>
              <p class="mx-auto max-w-md text-[13px] leading-relaxed">Abre cualquier enlace de pedido que te envíe tu vendedora y toca <strong>"Guardar en Mis Compras"</strong> para agregar su tienda aquí.</p>
            </div>
          } @else {
            <div class="mb-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              @for (s of home()?.stores || []; track s.businessId) {
                <article class="bp-card">
                  <div class="mb-3 flex items-center gap-3">
                    @if (s.logoUrl) {
                      <img [src]="s.logoUrl" [alt]="s.name" class="store-avatar-img" />
                    } @else {
                      <div class="store-avatar-fallback" [style.background]="s.brandPrimaryColor || '#ec4899'">
                        {{ storeInitial(s.name) }}
                      </div>
                    }
                    <div>
                      <h3 class="text-[15px] font-black text-[#5a2645]">{{ s.name }}</h3>
                      <div class="mt-1 flex flex-wrap gap-1.5">
                        <span class="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-extrabold text-violet-700">
                          <app-icon name="gem" [size]="12" />
                          <span>{{ s.points }} pts</span>
                        </span>
                        @if (s.isLive) {
                          <span class="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-black text-rose-700">
                            <span class="h-2 w-2 rounded-full bg-rose-600" aria-hidden="true"></span>
                            <span>EN VIVO</span>
                          </span>
                        }
                      </div>
                    </div>
                  </div>
                  <button type="button" class="store-view-btn" (click)="viewStoreOrders(s.businessId)">
                    <span>Ver mis compras en esta tienda</span>
                    <app-icon name="arrow-right" [size]="14" />
                  </button>
                </article>
              }
            </div>
          }

          <div class="flex items-start gap-2.5 rounded-2xl border border-dashed border-pink-400 bg-white/90 px-4 py-3.5 text-xs leading-relaxed">
            <app-icon name="lightbulb" [size]="18" class="text-pink-600 shrink-0" />
            <span>
              <strong>¿Compras con otra vendedora que usa Neni's App?</strong> Cuando te mande el enlace de tu pedido, ábrelo y toca <em>"Guardar pedido en Mis Compras"</em>; quedará conectada aquí para siempre.
            </span>
          </div>
        </section>
      }

      <!-- TAB 3: NOTIFICATIONS -->
      @if (activeTab() === 'notifications') {
        <section>
          @if (notifications().length > 0 && unreadCount() > 0) {
            <div class="mb-2.5 flex justify-end">
              <button type="button" class="pill-btn pill-soft" (click)="markAllRead()">
                <app-icon name="check" [size]="15" />
                <span>Marcar todo como leído</span>
              </button>
            </div>
          }

          @if (loadingNotifications()) {
            <div class="empty-state">
              <div class="spinner"></div>
              <p class="text-sm text-[#5a2645]">Cargando tus avisos...</p>
            </div>
          } @else if (notifications().length === 0) {
            <div class="empty-state">
              <span class="icon-tile icon-tile-lg icon-tile-violet"><app-icon name="bell" [size]="28" /></span>
              <h3 class="mt-3 mb-1.5 text-base font-black text-pink-900">Aún no tienes notificaciones</h3>
              <p class="mx-auto max-w-md text-[13px] leading-relaxed">Aquí verás avisos cuando confirmen tus pagos, preparen tus pedidos o el repartidor esté en camino.</p>
            </div>
          } @else {
            <div class="flex flex-col gap-2.5">
              @for (n of notifications(); track n.id) {
                <button type="button" class="notif-item" [class.unread]="!n.readAt" (click)="openNotification(n)">
                  <div class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" [style.background]="n.brandPrimaryColor || '#ec4899'"></div>
                  <div class="min-w-0 flex-1">
                    <div class="mb-0.5 flex justify-between gap-2 text-xs text-pink-800">
                      <span class="font-extrabold">{{ n.businessName }}</span>
                      <span>{{ n.createdAt | date:'d MMM, h:mm a' }}</span>
                    </div>
                    <strong class="block text-sm text-[#5a2645]">{{ n.title }}</strong>
                    <p class="mt-0.5 text-xs leading-relaxed text-[#5a2645]">{{ n.message }}</p>
                  </div>
                </button>
              }
            </div>
          }
        </section>
      }
    }

    <footer class="mt-6 flex items-center justify-center gap-1.5 text-center text-xs font-bold text-pink-700/80">
      <span>Hecho con</span>
      <app-icon name="heart" [size]="13" [filled]="true" class="text-pink-500" />
      <span>por Neni's App · Tus compras siempre contigo</span>
    </footer>
  </div>
</div>
    `,
})
export class BuyerPortalComponent implements OnInit {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly api = inject(ApiService);
    readonly auth = inject(AuthService);
    readonly pwaInstall = inject(PwaInstallService);
    private readonly push = inject(PushNotificationService);
    private readonly toast = inject(ToastService);

    readonly isLoggedIn = this.auth.isLoggedIn;

    // Claim / teaser context
    claimToken = signal<string | null>(null);
    teaser = signal<OrderTeaser | null>(null);

    // Auth form
    authMode = signal<'register' | 'login'>('register');
    name = '';
    phone = '';
    password = '';
    confirmPassword = '';
    acceptedLegal = false;
    showPassword = signal(false);
    authLoading = signal(false);
    authError = signal('');

    // Dashboard state
    home = signal<BuyerHomeDto | null>(null);
    orders = signal<BuyerOrderDto[]>([]);
    ordersTotal = signal(0);
    ordersPage = signal(1);
    orderFilter = signal<'open' | 'all' | 'closed'>('open');
    selectedBusinessId = signal<number | null>(null);
    loadingOrders = signal(false);
    loadingMore = signal(false);

    candidates = signal<ClientClaimCandidateDto[]>([]);
    claimingId = signal<number | null>(null);

    notifications = signal<BuyerNotificationDto[]>([]);
    loadingNotifications = signal(false);
    unreadCount = computed(() => this.notifications().filter(n => !n.readAt).length);

    activeTab = signal<'orders' | 'stores' | 'notifications'>('orders');
    showInstallGuide = signal(false);

    // Push notifications state
    pushState = signal<'idle' | 'prompt' | 'active' | 'denied' | 'ios-needs-pwa' | 'unsupported'>('idle');
    enablingPush = signal(false);

    ngOnInit(): void {
        try {
            localStorage.setItem('nenis_portal_mode', 'buyer');
        } catch { /* ignore */ }

        const token = this.route.snapshot.queryParamMap.get('claimToken')?.trim() || null;
        this.claimToken.set(token);

        if (token && !this.isLoggedIn()) {
            this.api.publicGetOrderTeaser(token).subscribe({
                next: (t) => {
                    this.teaser.set(t);
                    if (t.clientName && !this.name) this.name = t.clientName;
                    if (t.clientPhone && !this.phone) this.phone = t.clientPhone;
                },
                error: () => { /* optional preview */ }
            });
        }

        if (this.isLoggedIn()) {
            void this.initializeAuthenticatedPortal(token);
        }
    }

    setAuthMode(mode: 'register' | 'login'): void {
        this.authMode.set(mode);
        this.authError.set('');
    }

    submitAuth(): void {
        const registering = this.authMode() === 'register';
        this.authError.set('');

        if (registering && !this.name.trim()) {
            this.authError.set('Escribe tu nombre para continuar.');
            return;
        }

        const digits = this.phone.replace(/\D/g, '');
        const national = digits.length === 12 && digits.startsWith('52') ? digits.slice(2) : digits;
        if (!/^\d{10}$/.test(national)) {
            this.authError.set('Escribe un número celular de 10 dígitos.');
            return;
        }

        if (!this.password) {
            this.authError.set('Escribe tu contraseña.');
            return;
        }

        if (registering) {
            if (this.password.length < 8) {
                this.authError.set('Tu contraseña debe tener al menos 8 caracteres.');
                return;
            }
            if (this.password !== this.confirmPassword) {
                this.authError.set('Las contraseñas no coinciden.');
                return;
            }
            if (!this.acceptedLegal) {
                this.authError.set('Acepta los Términos y el Aviso de privacidad para continuar.');
                return;
            }
        }

        this.authLoading.set(true);
        const req$ = registering
            ? this.auth.registerWithPhone({
                name: this.name.trim(),
                phone: national,
                password: this.password,
                acceptedLegal: true,
                legalVersion: CURRENT_LEGAL_VERSION,
            })
            : this.auth.loginWithPhonePassword({
                phone: national,
                password: this.password,
            });

        req$.subscribe({
            next: () => {
                this.authLoading.set(false);
                try {
                    localStorage.setItem('nenis_portal_mode', 'buyer');
                } catch { /* ignore */ }
                this.toast.success(registering ? '¡Cuenta lista! Bienvenida a Neni’s.' : '¡Bienvenida de vuelta!');
                void this.initializeAuthenticatedPortal(this.claimToken());
            },
            error: (err) => {
                this.authLoading.set(false);
                this.authError.set(
                    err?.error?.message ||
                    (registering
                        ? 'No pudimos crear tu cuenta. Si ya te registraste antes, cambia a "Ya tengo cuenta".'
                        : 'Teléfono o contraseña incorrectos.')
                );
            }
        });
    }

    private async initializeAuthenticatedPortal(token: string | null): Promise<void> {
        if (token) {
            try {
                const res = await firstValueFrom(this.api.claimByOrderToken(token));
                if (res?.businessName) {
                    this.toast.success(`Guardamos tus compras de ${res.businessName}.`);
                }
            } catch (err: any) {
                if (err?.status === 409) {
                    this.toast.warning(err?.error?.message || 'Este perfil ya fue vinculado a otra cuenta.');
                }
            } finally {
                this.claimToken.set(null);
                this.teaser.set(null);
                await this.router.navigate([], { queryParams: {}, replaceUrl: true });
            }
        }

        this.refreshAll();
        void this.checkPushStatus();
    }

    refreshAll(): void {
        this.api.getBuyerHome().subscribe({
            next: (h) => this.home.set(h),
            error: () => { /* handled gracefully */ }
        });

        this.api.getClaimCandidates().subscribe({
            next: (list) => this.candidates.set(list ?? []),
            error: () => this.candidates.set([])
        });

        this.loadOrders(1, false);
        this.loadNotifications();
    }

    setOrderFilter(filter: 'open' | 'all' | 'closed'): void {
        this.orderFilter.set(filter);
        this.loadOrders(1, false);
    }

    setStoreFilter(businessId: number | null): void {
        this.selectedBusinessId.set(businessId);
        this.loadOrders(1, false);
    }

    viewStoreOrders(businessId: number): void {
        this.selectedBusinessId.set(businessId);
        this.orderFilter.set('all');
        this.activeTab.set('orders');
        this.loadOrders(1, false);
    }

    loadOrders(page: number, append: boolean): void {
        if (append) {
            this.loadingMore.set(true);
        } else {
            this.loadingOrders.set(true);
        }

        this.api.getBuyerOrders(
            this.orderFilter(),
            this.selectedBusinessId() ?? undefined,
            page,
            20
        ).subscribe({
            next: (res) => {
                this.ordersTotal.set(res.total ?? 0);
                this.ordersPage.set(res.page ?? page);
                if (append) {
                    this.orders.update(prev => [...prev, ...(res.orders ?? [])]);
                } else {
                    this.orders.set(res.orders ?? []);
                }
                this.loadingOrders.set(false);
                this.loadingMore.set(false);
            },
            error: () => {
                this.loadingOrders.set(false);
                this.loadingMore.set(false);
            }
        });
    }

    loadMoreOrders(): void {
        this.loadOrders(this.ordersPage() + 1, true);
    }

    claimCandidate(cand: ClientClaimCandidateDto): void {
        this.claimingId.set(cand.clientId);
        this.api.claimByPhone(cand.clientId).subscribe({
            next: () => {
                this.claimingId.set(null);
                this.toast.success(`¡${cand.businessName} vinculada a tus compras!`);
                this.refreshAll();
            },
            error: (err) => {
                this.claimingId.set(null);
                this.toast.error(err?.error?.message || 'No se pudo vincular esta tienda.');
            }
        });
    }

    loadNotifications(): void {
        this.loadingNotifications.set(true);
        this.api.getNotifications('buyer').subscribe({
            next: (list) => {
                this.notifications.set(list ?? []);
                this.loadingNotifications.set(false);
            },
            error: () => this.loadingNotifications.set(false)
        });
    }

    openNotificationsTab(): void {
        this.activeTab.set('notifications');
        this.loadNotifications();
    }

    openNotification(n: BuyerNotificationDto): void {
        if (!n.readAt) {
            this.api.markNotificationRead(n.id, 'buyer', n.businessId).subscribe({
                next: () => {
                    this.notifications.update(list =>
                        list.map(item => item.id === n.id ? { ...item, readAt: new Date().toISOString() } : item)
                    );
                }
            });
        }
        if (n.url) {
            void this.router.navigateByUrl(n.url);
        }
    }

    markAllRead(): void {
        this.api.markAllNotificationsRead('buyer').subscribe({
            next: () => {
                const now = new Date().toISOString();
                this.notifications.update(list => list.map(i => ({ ...i, readAt: i.readAt || now })));
                this.toast.success('Avisos marcados como leídos.');
            }
        });
    }

    async installPwa(): Promise<void> {
        const result = await this.pwaInstall.install();
        if (result === 'accepted') {
            this.toast.success('¡Neni’s App instalada en tu celular!');
            void this.checkPushStatus();
        }
    }

    private async checkPushStatus(): Promise<void> {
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
                // Asegurar sincronía del endpoint con role='buyer' en el backend
                this.push.subscribeToNotifications('buyer').catch(() => { /* silent */ });
                this.pushState.set('active');
                return;
            }
        }
        this.pushState.set('prompt');
    }

    async enableBuyerPush(): Promise<void> {
        this.enablingPush.set(true);
        try {
            const granted = await this.push.requestPermission();
            if (!granted) {
                this.pushState.set(this.push.getPermissionState() === 'denied' ? 'denied' : 'prompt');
                this.toast.warning('No se otorgó permiso para notificaciones.');
                return;
            }
            await this.push.subscribeToNotifications('buyer');
            this.pushState.set('active');
            this.toast.success('¡Notificaciones activadas para todas tus tiendas!');
        } catch {
            this.toast.error('No pudimos activar las notificaciones en este navegador.');
        } finally {
            this.enablingPush.set(false);
        }
    }

    logout(): void {
        try {
            localStorage.removeItem('nenis_portal_mode');
        } catch { /* ignore */ }
        this.auth.logout();
    }

    storeInitial(name: string): string {
        return (name || 'N').trim().charAt(0).toUpperCase();
    }

    statusLabel(status: string): string {
        switch (status) {
            case 'Pending': return 'Pendiente';
            case 'Confirmed': return 'Confirmado';
            case 'Shipped': return 'Empacado';
            case 'InRoute': return 'En camino';
            case 'InTransit': return 'Llegando';
            case 'Delivered': return 'Entregado';
            case 'NotDelivered': return 'No entregado';
            case 'Postponed': return 'Pospuesto';
            case 'Canceled': return 'Cancelado';
            default: return status;
        }
    }

    statusIcon(status: string): AppIconName {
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
}
