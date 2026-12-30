import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { BusinessBootstrapService } from '../../../core/services/business-bootstrap.service';
import { ThemeService } from '../../../core/services/theme.service';
import { UpsellService } from '../../../core/services/upsell.service';
import { ApiService } from '../../../core/services/api.service';
import { PushNotificationService } from '../../../core/services/push-notification.service';
import { PlanTierName } from '../../../core/models';
import { SubscriptionBannersComponent } from '../../../shared/components/subscription-banners/subscription-banners.component';
import { UpsellModalComponent } from '../../../shared/components/upsell-modal/upsell-modal.component';
import { BusinessSwitcherComponent } from '../../../shared/components/business-switcher/business-switcher.component';
import { PwaInstallComponent } from '../../../shared/components/pwa-install/pwa-install.component';

interface NavItem {
  label: string;
  iconPath: string;
  route: string;
  featureKey?: string;
  showLocked?: boolean;
}

const MOBILE_PREFERRED_ROUTES = ['/admin', '/admin/orders', '/admin/routes', '/admin/clients'];

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    SubscriptionBannersComponent,
    UpsellModalComponent,
    BusinessSwitcherComponent,
    PwaInstallComponent,
  ],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LayoutComponent implements OnInit, OnDestroy {
  @ViewChild('moreTrigger') private moreTrigger?: ElementRef<HTMLButtonElement>;

  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly push = inject(PushNotificationService);
  protected readonly bootstrap = inject(BusinessBootstrapService);
  protected readonly theme = inject(ThemeService);
  private readonly upsell = inject(UpsellService);

  readonly unreadNotifications = signal(0);
  readonly moreOpen = signal(false);
  readonly keyboardOpen = signal(false);
  private readonly currentUrl = signal(this.router.url);

  private routerSub?: Subscription;
  private viewportResizeHandler?: () => void;
  private focusBlurTimer?: ReturnType<typeof setTimeout>;
  private baselineViewportHeight = 0;

  protected readonly isSubscriptionAccessRestricted = computed(() =>
    (this.auth.currentRole() === 'Owner' || this.auth.currentRole() === 'Admin') && (
      !this.bootstrap.accessCheckSettled() ||
      this.bootstrap.isLocked() ||
      this.bootstrap.error() !== null
    ),
  );

  readonly canCreateOrders = computed(() =>
    this.auth.currentRole() !== 'Driver' &&
    this.auth.currentRole() !== 'Scaner' &&
    !this.isSubscriptionAccessRestricted(),
  );

  readonly navItems = computed<NavItem[]>(() => {
    const role = this.auth.currentRole();
    const allItems: NavItem[] = [
      { label: 'Inicio', iconPath: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z', route: '/admin' },
      { label: 'Pedidos', iconPath: 'm16.5 9.4-9-5.19M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16ZM3.3 7 12 12l8.7-5M12 22V12', route: '/admin/orders' },
      { label: 'Rutas', iconPath: 'M6 19a3 3 0 1 0 0-.01M18 5a3 3 0 1 0 0-.01M6 16V8a3 3 0 0 1 3-3h6M18 8v8a3 3 0 0 1-3 3h-6', route: '/admin/routes' },
      { label: 'Clientas', iconPath: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75', route: '/admin/clients' },
      { label: 'Enviar enlaces', iconPath: 'M4 5h16a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H8l-4 3V7a2 2 0 0 1 2-2ZM8 9.5a1.8 1.8 0 0 1 3-1.3l1 1 1-1a1.8 1.8 0 0 1 3 1.3c0 1.9-4 4-4 4s-4-2.1-4-4Z', route: '/admin/send-links' },
      { label: 'Venta Contado', iconPath: 'M20 7V5a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h15v10a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3V6M16 13h2', route: '/admin/orders/cash-sales' },
      { label: 'Inventario', iconPath: 'm3 9 2 11h14l2-11ZM8 9a4 4 0 0 1 8 0M12 3v6M7 13v3M12 13v3M17 13v3', route: '/admin/inventory', featureKey: 'LabelPrinting', showLocked: true },
      { label: 'Etiquetas', iconPath: 'M20.59 13.41 13.42 20.6a2 2 0 0 1-2.83 0L3.4 13.4a2 2 0 0 1-.59-1.41V5a2 2 0 0 1 2-2h7a2 2 0 0 1 1.41.59l7.18 7.18a2 2 0 0 1 0 2.83ZM7.5 7.5h.01', route: '/admin/labels', featureKey: 'LabelPrinting', showLocked: true },
      { label: 'Tandas', iconPath: 'm17 1 4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3', route: '/admin/tandas', featureKey: 'TandasRaffles', showLocked: true },
      { label: 'Ruletas', iconPath: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20ZM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6ZM12 2v7M12 15v7M2 12h7M15 12h7', route: '/admin/raffles', featureKey: 'TandasRaffles', showLocked: true },
      { label: 'Proveedores', iconPath: 'M2 20h20M4 20V9l6 3V9l6 3V5h4v15M8 16h1M12 16h1M16 16h1', route: '/admin/suppliers' },
      { label: 'Reportes', iconPath: 'M4 19V5M4 19h17M8 16v-4M12 16V8M16 16v-6M20 16v-9', route: '/admin/reports', featureKey: 'Exports', showLocked: true },
      { label: 'Notificaciones', iconPath: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4', route: '/admin/notifications' },
      { label: 'Configuración', iconPath: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 2.94-.08-.02a1.7 1.7 0 0 0-1.7.6l-.05.07h-3.4l-.05-.07a1.7 1.7 0 0 0-1.7-.6l-.08.02-1.7-2.94.06-.06A1.7 1.7 0 0 0 9.74 15l-.08-.04v-3.4l.08-.04A1.7 1.7 0 0 0 9.4 9.64l-.06-.06 1.7-2.94.08.02a1.7 1.7 0 0 0 1.7-.6l.05-.07h3.4l.05.07a1.7 1.7 0 0 0 1.7.6l.08-.02 1.7 2.94-.06.06A1.7 1.7 0 0 0 19.4 11.5l.08.04v3.4z', route: '/admin/settings' },
      { label: 'Mi plan', iconPath: 'm12 3 2.7 5.5 6 .9-4.3 4.2 1 5.9-5.4-2.8-5.4 2.8 1-5.9-4.3-4.2 6-.9L12 3Z', route: '/admin/subscription' },
    ];

    if (role === 'Driver' && !this.isSubscriptionAccessRestricted()) {
      return allItems.filter(item => item.route === '/admin/routes');
    }

    return allItems.filter(item => this.canShow(item));
  });

  readonly mobilePrimaryItems = computed<NavItem[]>(() => {
    const items = this.navItems();
    const preferred = MOBILE_PREFERRED_ROUTES
      .map(route => items.find(item => item.route === route))
      .filter((item): item is NavItem => Boolean(item));

    for (const item of items) {
      if (preferred.length >= 4) break;
      if (!preferred.some(selected => selected.route === item.route)) preferred.push(item);
    }

    return preferred.slice(0, this.canCreateOrders() ? 3 : 4);
  });

  readonly mobileMoreItems = computed<NavItem[]>(() => {
    const primaryRoutes = new Set(this.mobilePrimaryItems().map(item => item.route));
    return this.navItems().filter(item => !primaryRoutes.has(item.route));
  });

  readonly isMoreRouteActive = computed(() => {
    const currentPath = this.currentUrl().split('?')[0].split('#')[0];
    return this.mobileMoreItems().some(item =>
      currentPath === item.route || currentPath.startsWith(`${item.route}/`),
    );
  });

  ngOnInit(): void {
    this.bootstrap.load();
    this.loadUnreadNotifications();
    this.syncAdminPushSilent();

    // Cierra el sheet automáticamente al navegar (incluyendo swipe-back en iOS Safari).
    this.routerSub = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => {
        this.currentUrl.set(event.urlAfterRedirects);
        if (this.moreOpen()) this.moreOpen.set(false);
        this.keyboardOpen.set(false);
      });

    this.initIosViewportWatchers();
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
    if (this.focusBlurTimer) clearTimeout(this.focusBlurTimer);
    if (typeof window !== 'undefined' && window.visualViewport && this.viewportResizeHandler) {
      window.visualViewport.removeEventListener('resize', this.viewportResizeHandler);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.moreOpen()) this.closeMore(true);
  }

  @HostListener('window:resize')
  onResize(): void {
    if (typeof window !== 'undefined' && window.innerWidth > 1024 && this.moreOpen()) {
      this.moreOpen.set(false);
    }
  }

  @HostListener('document:focusin', ['$event'])
  onDocumentFocusIn(event: FocusEvent): void {
    if (this.isEditableTarget(event.target)) {
      if (this.focusBlurTimer) clearTimeout(this.focusBlurTimer);
      this.keyboardOpen.set(true);
    }
  }

  @HostListener('document:focusout', ['$event'])
  onDocumentFocusOut(event: FocusEvent): void {
    if (!this.isEditableTarget(event.target)) return;
    if (this.focusBlurTimer) clearTimeout(this.focusBlurTimer);
    this.focusBlurTimer = setTimeout(() => {
      if (!this.isEditableTarget(document.activeElement)) {
        this.keyboardOpen.set(false);
      }
    }, 120);
  }

  private initIosViewportWatchers(): void {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    this.baselineViewportHeight = window.innerHeight;
    this.viewportResizeHandler = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      if (window.innerWidth > 1024) {
        this.keyboardOpen.set(false);
        return;
      }
      // Si el viewport visual cae >150px respecto al alto base, el teclado virtual iOS está abierto.
      const heightDrop = Math.max(this.baselineViewportHeight, window.innerHeight) - vv.height;
      if (heightDrop > 150) {
        this.keyboardOpen.set(true);
      } else if (!this.isEditableTarget(document.activeElement)) {
        this.keyboardOpen.set(false);
      }
    };
    window.visualViewport.addEventListener('resize', this.viewportResizeHandler, { passive: true });
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const type = (target as HTMLInputElement).type;
      return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color'].includes(type);
    }
    return target.isContentEditable;
  }

  private loadUnreadNotifications(): void {
    if (
      this.auth.currentRole() !== 'Driver' &&
      !this.isSubscriptionAccessRestricted()
    ) {
      this.api.getUnreadNotificationsCount('seller').subscribe({
        next: count => this.unreadNotifications.set(count),
        error: () => { /* Navegación resiliente aunque la API no responda. */ },
      });
    }
  }

  private syncAdminPushSilent(): void {
    if (this.auth.currentRole() === 'Driver') return;
    // En iOS Safari/PWA jamás pedimos permiso sin clic; solo resincronizamos si ya fue concedido.
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      this.push.subscribeToNotifications('admin').catch(() => { /* silent */ });
    }
  }

  protected canShow(item: NavItem): boolean {
    if (this.isSubscriptionAccessRestricted()) return true;
    if (!item.featureKey) return true;
    if (this.bootstrap.hasFeature(item.featureKey)) return true;
    return !!item.showLocked;
  }

  protected isLocked(item: NavItem): boolean {
    if (this.isSubscriptionBlockedItem(item)) return true;
    return this.isFeatureLocked(item);
  }

  protected isSubscriptionBlockedItem(item: NavItem): boolean {
    return this.isSubscriptionAccessRestricted() && item.route !== '/admin/subscription';
  }

  private isFeatureLocked(item: NavItem): boolean {
    return !!item.featureKey && !this.bootstrap.hasFeature(item.featureKey);
  }

  protected requiredPlan(item: NavItem): PlanTierName {
    if (!item.featureKey) return 'Básico';
    const feat = this.bootstrap.featureCatalog().find(f => f.key === item.featureKey);
    return (feat?.requiredPlan as PlanTierName) ?? 'Pro';
  }

  protected onNavClick(item: NavItem, event: MouseEvent): void {
    if (this.isSubscriptionBlockedItem(item)) {
      event.preventDefault();
      return;
    }
    if (this.isFeatureLocked(item)) {
      event.preventDefault();
      this.closeMore();
      this.upsell.open(item.featureKey ?? '', item.label, this.requiredPlan(item));
      return;
    }
    this.closeMore();
  }

  protected preventBackdropScroll(event: TouchEvent): void {
    event.preventDefault();
  }

  protected toggleMore(): void {
    this.moreOpen.update(open => !open);
  }

  protected closeMore(restoreFocus = false): void {
    if (!this.moreOpen()) return;
    this.moreOpen.set(false);
    if (restoreFocus) {
      queueMicrotask(() => this.moreTrigger?.nativeElement.focus({ preventScroll: true }));
    }
  }

  protected brandInitial(): string {
    const name = this.theme.name() || this.auth.displayName() || 'N';
    return name.trim().charAt(0).toUpperCase();
  }

  protected homeRoute(): string {
    return this.auth.currentRole() === 'Driver' ? '/admin/routes' : '/admin';
  }

  protected userDisplayName(): string {
    return this.auth.displayName() || this.theme.name() || 'Mi negocio';
  }

  protected userRoleLabel(): string {
    const role = this.auth.currentRole();
    if (role === 'Driver') return 'Repartidora';
    if (role === 'Scaner') return 'Escáner';
    return 'Administradora';
  }

  protected greeting(): string {
    const hour = new Date().getHours();
    const name = this.auth.displayName() || 'Hermosa';
    if (hour < 12) return `Buenos días, ${name}`;
    if (hour < 18) return `Buenas tardes, ${name}`;
    return `Buenas noches, ${name}`;
  }

  protected todayDate(): string {
    const date = new Date();
    const options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
    const text = date.toLocaleDateString('es-MX', options);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  protected userInitial(): string {
    const name = this.auth.displayName() || this.theme.name();
    return name ? name.trim().charAt(0).toUpperCase() : '?';
  }

  protected logout(): void {
    this.closeMore();
    this.auth.logout();
  }

  protected deleteAccount(): void {
    this.closeMore();
    const confirmed = window.confirm(
      'Esta acción elimina tu cuenta, cierra tus sesiones y borra tus datos personales. Los historiales operativos necesarios pueden conservarse anonimizados. ¿Deseas continuar?'
    );
    if (!confirmed) return;

    this.auth.deleteAccount().subscribe({
      error: (error: unknown) => {
        const response = error as { error?: { message?: unknown } };
        const message = typeof response.error?.message === 'string'
          ? response.error.message
          : 'No pudimos eliminar tu cuenta. Inténtalo nuevamente.';
        window.alert(message);
      },
    });
  }
}
