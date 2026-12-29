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
    imports: [CommonModule, FormsModule, RouterLink],
    changeDetection: ChangeDetectionStrategy.OnPush,
    styleUrl: './buyer-portal.component.css',
    template: `
<div class="buyer-shell">
  <div class="buyer-container">

    <!-- Header -->
    <header class="buyer-header">
      <div class="brand-cluster">
        <img src="assets/brand/nenis-logo.png" alt="Neni's App" class="brand-logo" />
        <div>
          <span class="brand-eyebrow">MIS COMPRAS · MULTI-TIENDA</span>
          <h1 class="brand-title">
            @if (isLoggedIn() && home(); as h) {
              ¡Hola, {{ h.displayName }}! 💖
            } @else {
              Todas tus compras en un lugar 🛍️
            }
          </h1>
        </div>
      </div>

      @if (isLoggedIn()) {
        <div class="header-actions">
          @if (auth.hasOwnerMembership()) {
            <a routerLink="/admin" class="pill-btn pill-soft">🏪 Panel vendedora</a>
          }
          <button type="button" class="pill-btn pill-ghost" (click)="logout()">Salir</button>
        </div>
      }
    </header>

    <!-- ═══════════════ UNAUTHENTICATED VIEW ═══════════════ -->
    @if (!isLoggedIn()) {
      <section class="auth-grid">
        <!-- Teaser preview when arriving from an order link -->
        @if (teaser(); as t) {
          <article class="teaser-card">
            <div class="teaser-store">
              @if (t.businessLogoUrl) {
                <img [src]="t.businessLogoUrl" [alt]="t.businessName" class="store-avatar-img" />
              } @else {
                <div class="store-avatar-fallback">{{ storeInitial(t.businessName) }}</div>
              }
              <div>
                <p class="teaser-eyebrow">Pedido listo para guardar</p>
                <h2 class="teaser-store-name">{{ t.businessName }}</h2>
              </div>
            </div>
            <div class="teaser-meta">
              <span>👤 {{ t.clientName }}</span>
              <span>🛍️ {{ t.itemsCount }} artículo{{ t.itemsCount === 1 ? '' : 's' }}</span>
              <span class="teaser-total">{{ t.total | currency:'MXN':'symbol-narrow' }}</span>
            </div>
            <p class="teaser-note">
              Inicia sesión o crea tu cuenta en segundos para guardar este pedido, enlazar tus otras tiendas que usen Neni's App y activar tus notificaciones ✨
            </p>
            @if (claimToken()) {
              <a [routerLink]="['/pedido', claimToken()]" class="back-order-link">← Volver a ver este pedido sin cuenta</a>
            }
          </article>
        }

        <!-- Value prop + PWA highlight -->
        <article class="benefits-card">
          <div class="benefits-badge">✨ GRATIS PARA CLIENTAS</div>
          <h2 class="benefits-title">Instala Neni's App y lleva el control de todas tus compras</h2>
          <p class="benefits-copy">
            No importa con cuántas vendedoras compres: si usan <strong>Neni's App</strong>, aquí ves todos tus pedidos, saldos, entregas en vivo y puntos juntos.
          </p>
          <ul class="benefits-list">
            <li><span>🏪</span><div><strong>Todas tus vendedoras en una sola app</strong><small>Tus pedidos, comprobantes y puntos organizados por tienda.</small></div></li>
            <li><span>🔔</span><div><strong>Notificaciones en tiempo real</strong><small>Entérate cuando confirmen tu pago, armen tu paquete o el repartidor vaya en camino.</small></div></li>
            <li><span>📲</span><div><strong>Se instala directo desde tu navegador</strong><small>Sin descargar de Play Store ni App Store y sin ocupar espacio.</small></div></li>
          </ul>

          @if (pwaInstall.canInstall()) {
            <button type="button" class="cta-install-inline" (click)="installPwa()">
              📲 Instalar Neni's App en mi celular
            </button>
          } @else if (pwaInstall.isInstalled()) {
            <div class="installed-pill">✅ Ya estás usando Neni's App instalada</div>
          }
        </article>

        <!-- Auth form card -->
        <article class="auth-card">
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

          <form class="auth-form" (ngSubmit)="submitAuth()">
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
              <small class="field-hint">
                Usamos tu teléfono para encontrar automáticamente tus pedidos con todas las vendedoras que usan Neni's App 💖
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
                  {{ showPassword() ? 'Ocultar' : 'Ver' }}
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
                  Acepto los <a href="https://nenisapp.com/terms.html" target="_blank" rel="noopener">Términos</a>
                  y el <a href="https://nenisapp.com/privacy.html" target="_blank" rel="noopener">Aviso de privacidad</a>.
                </span>
              </label>
            }

            @if (authError()) {
              <div class="error-box" role="alert">⚠️ {{ authError() }}</div>
            }

            <button type="submit" class="cta-primary" [disabled]="authLoading()">
              @if (authLoading()) {
                Entrando...
              } @else if (authMode() === 'register') {
                ✨ Crear cuenta y ver mis compras
              } @else {
                🛍️ Entrar a mis compras
              }
            </button>
          </form>

          <p class="seller-link-note">
            ¿Eres vendedora y quieres administrar tu tienda?
            <a routerLink="/login">Inicia sesión aquí →</a>
          </p>
        </article>
      </section>
    } @else {
      <!-- ═══════════════ AUTHENTICATED BUYER DASHBOARD ═══════════════ -->

      <!-- Quick KPI / Points + Action Strip -->
      <section class="action-strip">
        <!-- PWA Install Card -->
        @if (!pwaInstall.isInstalled()) {
          <article class="promo-card promo-install">
            <div class="promo-head">
              <span class="promo-icon">📲</span>
              <div>
                <h3>Instala Neni's App en tu celular</h3>
                <p>Abre todas tus compras con un toque y recibe notificaciones como app nativa.</p>
              </div>
            </div>
            @if (pwaInstall.canInstall()) {
              <button type="button" class="promo-btn promo-btn-pink" (click)="installPwa()">
                📲 Instalar ahora
              </button>
            } @else {
              <button type="button" class="promo-btn promo-btn-outline" (click)="showInstallGuide.set(!showInstallGuide())">
                {{ showInstallGuide() ? 'Ocultar pasos' : 'Ver cómo instalarla (2 pasos)' }}
              </button>
            }
            @if (showInstallGuide()) {
              <div class="install-steps">
                @if (pwaInstall.isInAppBrowser()) {
                  <p><strong>1.</strong> Toca el menú <strong>⋯</strong> o <strong>⋮</strong> arriba y elige <strong>"Abrir en Chrome"</strong> o <strong>"Abrir en Safari"</strong>.</p>
                  <p><strong>2.</strong> Ya en tu navegador, toca <strong>"Instalar app"</strong> o <strong>"Agregar a pantalla de inicio"</strong>.</p>
                } @else if (pwaInstall.isIos()) {
                  <p><strong>1.</strong> Toca el botón <strong>Compartir ⬆️</strong> en la barra inferior de Safari.</p>
                  <p><strong>2.</strong> Desliza y elige <strong>"Agregar a pantalla de inicio" ➕</strong> y luego <strong>Agregar</strong>.</p>
                } @else {
                  <p><strong>1.</strong> Toca el menú <strong>⋮</strong> en la esquina superior derecha de tu navegador.</p>
                  <p><strong>2.</strong> Elige <strong>"Instalar aplicación"</strong> o <strong>"Agregar a pantalla principal"</strong>.</p>
                }
              </div>
            }
          </article>
        }

        <!-- Push Notifications Card -->
        <article class="promo-card" [class.promo-push-active]="pushState() === 'active'" [class.promo-push]="pushState() !== 'active'">
          <div class="promo-head">
            <span class="promo-icon">{{ pushState() === 'active' ? '🔔' : '🔕' }}</span>
            <div>
              @if (pushState() === 'active') {
                <h3>Notificaciones activas ✨</h3>
                <p>Te avisaremos de pagos confirmados y entregas de todas tus tiendas.</p>
              } @else if (pushState() === 'ios-needs-pwa') {
                <h3>Activa tus notificaciones</h3>
                <p>En iPhone, primero agrega Neni's App a tu pantalla de inicio y ábrela desde ahí para activar avisos.</p>
              } @else if (pushState() === 'denied') {
                <h3>Notificaciones bloqueadas</h3>
                <p>Permítelas desde los ajustes de tu navegador (icono de candado junto a la dirección) para recibir avisos.</p>
              } @else {
                <h3>Activa tus notificaciones</h3>
                <p>Recibe avisos de tus pedidos, pagos confirmados y repartidor en camino de todas tus vendedoras.</p>
              }
            </div>
          </div>

          @if (pushState() === 'prompt' || pushState() === 'idle') {
            <button type="button" class="promo-btn promo-btn-pink" [disabled]="enablingPush()" (click)="enableBuyerPush()">
              {{ enablingPush() ? 'Activando...' : '🔔 Activar notificaciones' }}
            </button>
          } @else if (pushState() === 'active') {
            <span class="active-badge">✅ Conectado</span>
          }
        </article>
      </section>

      <!-- Discovered Stores by Phone (Fan-out Claiming) -->
      @if (candidates().length > 0) {
        <section class="discover-card">
          <div class="discover-head">
            <span class="discover-emoji">✨</span>
            <div>
              <h2>¡Encontramos compras tuyas en otras tiendas!</h2>
              <p>Con tu número de teléfono detectamos estas vendedoras que usan Neni's App. Toca para vincularlas a tu cuenta:</p>
            </div>
          </div>
          <div class="discover-list">
            @for (cand of candidates(); track cand.clientId) {
              <div class="discover-item">
                <div class="discover-info">
                  <strong>{{ cand.businessName }}</strong>
                  <span>Registrada como "{{ cand.clientName }}" · {{ cand.ordersCount }} pedido{{ cand.ordersCount === 1 ? '' : 's' }}</span>
                </div>
                <button type="button" class="btn-claim"
                        [disabled]="claimingId() === cand.clientId"
                        (click)="claimCandidate(cand)">
                  {{ claimingId() === cand.clientId ? 'Vinculando...' : 'Vincular ✨' }}
                </button>
              </div>
            }
          </div>
        </section>
      }

      <!-- Active Order Spotlight -->
      @if (home()?.activeOrder; as ao) {
        <section class="active-order-card">
          <div class="active-order-top">
            <span class="store-chip">
              <span class="store-dot" [style.background]="ao.brandPrimaryColor || '#ec4899'"></span>
              {{ ao.businessName }}
            </span>
            <span class="status-pill">{{ statusLabel(ao.status) }}</span>
          </div>
          <div class="active-order-body">
            <div>
              <p class="active-order-kicker">Tu próximo pedido activo</p>
              <h3>Pedido #{{ ao.orderNumber || ao.orderId }} · {{ ao.total | currency:'MXN':'symbol-narrow' }}</h3>
              @if (ao.scheduledDeliveryDate) {
                <p class="active-order-date">📅 Entrega: {{ ao.scheduledDeliveryDate | date:"EEEE d 'de' MMMM" }}</p>
              }
            </div>
            @if (ao.accessToken) {
              <a [routerLink]="['/pedido', ao.accessToken]" class="cta-track">
                Ver pedido y rastrear →
              </a>
            }
          </div>
        </section>
      }

      <!-- Summary Counters -->
      @if (home(); as h) {
        <section class="kpi-row">
          <div class="kpi-box">
            <span class="kpi-val">{{ h.stores.length }}</span>
            <span class="kpi-lbl">Tiendas vinculadas</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-val">💎 {{ h.totalPoints }}</span>
            <span class="kpi-lbl">Puntos acumulados</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-val">{{ ordersTotal() }}</span>
            <span class="kpi-lbl">Pedidos en vista</span>
          </div>
        </section>
      }

      <!-- Portal Navigation Tabs -->
      <nav class="portal-tabs" role="tablist">
        <button type="button" role="tab" class="portal-tab" [class.active]="activeTab() === 'orders'"
                (click)="activeTab.set('orders')">
          🛍️ Mis Compras
        </button>
        <button type="button" role="tab" class="portal-tab" [class.active]="activeTab() === 'stores'"
                (click)="activeTab.set('stores')">
          🏪 Mis Tiendas ({{ home()?.stores?.length || 0 }})
        </button>
        <button type="button" role="tab" class="portal-tab" [class.active]="activeTab() === 'notifications'"
                (click)="openNotificationsTab()">
          🔔 Avisos
          @if (unreadCount() > 0) {
            <span class="unread-badge">{{ unreadCount() }}</span>
          }
        </button>
      </nav>

      <!-- TAB 1: ORDERS -->
      @if (activeTab() === 'orders') {
        <section class="orders-section">
          <div class="filter-bar">
            <div class="chip-group">
              <button type="button" class="filter-chip" [class.active]="orderFilter() === 'open'"
                      (click)="setOrderFilter('open')">En curso</button>
              <button type="button" class="filter-chip" [class.active]="orderFilter() === 'all'"
                      (click)="setOrderFilter('all')">Todos</button>
              <button type="button" class="filter-chip" [class.active]="orderFilter() === 'closed'"
                      (click)="setOrderFilter('closed')">Entregados / Cerrados</button>
            </div>

            @if ((home()?.stores?.length || 0) > 1) {
              <div class="store-filter-scroll">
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
              <p>Cargando tus compras...</p>
            </div>
          } @else if (orders().length === 0) {
            <div class="empty-state">
              <span class="empty-emoji">🛍️</span>
              <h3>Aún no hay pedidos en este filtro</h3>
              <p>Cuando una vendedora que use Neni's App te comparta el enlace de tu pedido, toca <strong>"Guardar en Mis Compras"</strong> y aparecerá aquí automáticamente.</p>
              @if (orderFilter() !== 'all') {
                <button type="button" class="pill-btn pill-soft" (click)="setOrderFilter('all')">Ver todos mis pedidos</button>
              }
            </div>
          } @else {
            <div class="order-cards">
              @for (o of orders(); track o.orderId) {
                <article class="order-card">
                  <div class="order-card-head">
                    <div class="order-store-row">
                      @if (o.logoUrl) {
                        <img [src]="o.logoUrl" [alt]="o.businessName" class="store-avatar-sm" />
                      } @else {
                        <div class="store-avatar-sm-fallback" [style.background]="o.brandPrimaryColor || '#ec4899'">
                          {{ storeInitial(o.businessName) }}
                        </div>
                      }
                      <div>
                        <strong class="order-store-name">{{ o.businessName }}</strong>
                        <span class="order-sub">Pedido #{{ o.orderNumber || o.orderId }} · {{ o.createdAt | date:'d MMM yyyy' }}</span>
                      </div>
                    </div>
                    <span class="status-pill" [attr.data-status]="o.status">{{ statusLabel(o.status) }}</span>
                  </div>

                  <div class="order-card-meta">
                    <span>🛍️ {{ o.itemsCount }} artículo{{ o.itemsCount === 1 ? '' : 's' }}</span>
                    @if (o.scheduledDeliveryDate) {
                      <span>📅 {{ o.scheduledDeliveryDate | date:'d MMM' }}</span>
                    }
                    <strong class="order-price">{{ o.total | currency:'MXN':'symbol-narrow' }}</strong>
                  </div>

                  @if (o.accessToken) {
                    <a [routerLink]="['/pedido', o.accessToken]" class="order-open-link">
                      Abrir detalle, pagos y rastreo →
                    </a>
                  }
                </article>
              }
            </div>

            @if (orders().length < ordersTotal()) {
              <div class="load-more-wrap">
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
        <section class="stores-section">
          @if ((home()?.stores?.length || 0) === 0) {
            <div class="empty-state">
              <span class="empty-emoji">🏪</span>
              <h3>Todavía no tienes tiendas vinculadas</h3>
              <p>Abre cualquier enlace de pedido que te envíe tu vendedora y toca <strong>"Guardar en Mis Compras"</strong> para agregar su tienda aquí.</p>
            </div>
          } @else {
            <div class="store-grid">
              @for (s of home()?.stores || []; track s.businessId) {
                <article class="store-card">
                  <div class="store-card-top">
                    @if (s.logoUrl) {
                      <img [src]="s.logoUrl" [alt]="s.name" class="store-avatar-img" />
                    } @else {
                      <div class="store-avatar-fallback" [style.background]="s.brandPrimaryColor || '#ec4899'">
                        {{ storeInitial(s.name) }}
                      </div>
                    }
                    <div class="store-card-info">
                      <h3>{{ s.name }}</h3>
                      <div class="store-tags">
                        <span class="points-tag">💎 {{ s.points }} pts</span>
                        @if (s.isLive) {
                          <span class="live-tag">🔴 EN VIVO</span>
                        }
                      </div>
                    </div>
                  </div>
                  <button type="button" class="store-view-btn" (click)="viewStoreOrders(s.businessId)">
                    Ver mis compras en esta tienda →
                  </button>
                </article>
              }
            </div>
          }

          <div class="info-banner">
            💡 <strong>¿Compras con otra vendedora que usa Neni's App?</strong> Cuando te mande el enlace de tu pedido, ábrelo y toca <em>"Guardar pedido en Mis Compras"</em>; quedará conectada aquí para siempre.
          </div>
        </section>
      }

      <!-- TAB 3: NOTIFICATIONS -->
      @if (activeTab() === 'notifications') {
        <section class="notif-section">
          @if (notifications().length > 0 && unreadCount() > 0) {
            <div class="notif-toolbar">
              <button type="button" class="pill-btn pill-soft" (click)="markAllRead()">
                ✓ Marcar todo como leído
              </button>
            </div>
          }

          @if (loadingNotifications()) {
            <div class="empty-state">
              <div class="spinner"></div>
              <p>Cargando tus avisos...</p>
            </div>
          } @else if (notifications().length === 0) {
            <div class="empty-state">
              <span class="empty-emoji">🔔</span>
              <h3>Aún no tienes notificaciones</h3>
              <p>Aquí verás avisos cuando confirmen tus pagos, preparen tus pedidos o el repartidor esté en camino.</p>
            </div>
          } @else {
            <div class="notif-list">
              @for (n of notifications(); track n.id) {
                <button type="button" class="notif-item" [class.unread]="!n.readAt" (click)="openNotification(n)">
                  <div class="notif-dot" [style.background]="n.brandPrimaryColor || '#ec4899'"></div>
                  <div class="notif-body">
                    <div class="notif-top">
                      <span class="notif-store">{{ n.businessName }}</span>
                      <span class="notif-date">{{ n.createdAt | date:'d MMM, h:mm a' }}</span>
                    </div>
                    <strong class="notif-title">{{ n.title }}</strong>
                    <p class="notif-msg">{{ n.message }}</p>
                  </div>
                </button>
              }
            </div>
          }
        </section>
      }
    }

    <footer class="buyer-footer">
      Hecho con 🎀 por Neni's App · Tus compras siempre contigo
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
                this.toast.success(registering ? '¡Cuenta lista! Bienvenida a Neni’s 💖' : '¡Bienvenida de vuelta! 💖');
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
                    this.toast.success(`✅ Guardamos tus compras de ${res.businessName} ✨`);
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
                this.toast.success(`🏪 ¡${cand.businessName} vinculada a tus compras!`);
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
            this.api.markNotificationRead(n.id).subscribe({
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
                this.toast.success('Avisos marcados como leídos ✨');
            }
        });
    }

    async installPwa(): Promise<void> {
        const result = await this.pwaInstall.install();
        if (result === 'accepted') {
            this.toast.success('🎉 ¡Neni’s App instalada en tu celular!');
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
            this.toast.success('🔔 ¡Notificaciones activadas para todas tus tiendas!');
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
            case 'Pending': return '⏳ Pendiente';
            case 'Confirmed': return '✅ Confirmado';
            case 'Shipped': return '📦 Empacado';
            case 'InRoute': return '🚚 En camino';
            case 'InTransit': return '🚗 Llegando';
            case 'Delivered': return '🎉 Entregado';
            case 'NotDelivered': return '⚠️ No entregado';
            case 'Postponed': return '📅 Pospuesto';
            case 'Canceled': return '❌ Cancelado';
            default: return status;
        }
    }
}
