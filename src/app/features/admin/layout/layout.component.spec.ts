import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { LayoutComponent } from './layout.component';
import { AuthService } from '../../../core/services/auth.service';
import { ApiService } from '../../../core/services/api.service';
import { BusinessBootstrapService } from '../../../core/services/business-bootstrap.service';
import { ThemeService } from '../../../core/services/theme.service';
import { UpsellService } from '../../../core/services/upsell.service';
import { PushNotificationService } from '../../../core/services/push-notification.service';
import { PwaInstallService } from '../../../core/services/pwa-install.service';

describe('LayoutComponent (menú estilo Regi Bazar + compatibilidad iOS)', () => {
  function setup(role = 'Owner') {
    const authMock = {
      currentRole: signal(role),
      displayName: signal('Ana'),
      memberships: signal([{ businessId: 1, businessName: 'Boutique Ana', role }]),
      activeBusinessId: signal(1),
      isLoggedIn: signal(true),
      logout: vi.fn(),
      deleteAccount: vi.fn(() => of(void 0)),
    };
    const bootstrapMock = {
      load: vi.fn(),
      accessCheckSettled: signal(true),
      isLocked: signal(false),
      error: signal(null),
      loaded: signal(true),
      me: signal({ name: 'Boutique Ana' }),
      featureCatalog: signal([]),
      hasFeature: vi.fn(() => true),
      subscriptionStatus: signal('Active'),
      daysLeft: signal(0),
      pendingPlanTier: signal(null),
      pendingPlanEffectiveAt: signal(null),
    };
    const themeMock = {
      name: signal('Boutique Ana'),
      logoUrl: signal(null),
    };
    const apiMock = {
      getUnreadNotificationsCount: vi.fn(() => of(3)),
    };
    const pushMock = {
      subscribeToNotifications: vi.fn(() => Promise.resolve()),
    };
    const pwaMock = {
      canInstall: signal(false),
      isInstalled: signal(false),
      install: vi.fn(),
    };
    const upsellMock = {
      open: vi.fn(),
      request: signal(null),
      isOpen: signal(false),
      state: signal(null),
      close: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [LayoutComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authMock },
        { provide: BusinessBootstrapService, useValue: bootstrapMock },
        { provide: ThemeService, useValue: themeMock },
        { provide: ApiService, useValue: apiMock },
        { provide: PushNotificationService, useValue: pushMock },
        { provide: PwaInstallService, useValue: pwaMock },
        { provide: UpsellService, useValue: upsellMock },
      ],
    });

    const fixture = TestBed.createComponent(LayoutComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  }

  it('muestra 3 accesos primarios + botón Nuevo + Más para administradora', () => {
    const { component } = setup('Owner');
    expect(component.canCreateOrders()).toBe(true);
    expect(component.mobilePrimaryItems().map(i => i.route)).toEqual([
      '/admin',
      '/admin/orders',
      '/admin/routes',
    ]);
    expect(component.mobileMoreItems().some(i => i.route === '/admin/clients')).toBe(true);
    expect(component.mobileMoreItems().some(i => i.route === '/admin/orders/cash-sales')).toBe(true);
    expect(component.unreadNotifications()).toBe(3);
  });

  it('limita el menú solo a Rutas para rol Driver y mantiene acceso Cuenta en el dock', () => {
    const { fixture, component } = setup('Driver');
    expect(component.canCreateOrders()).toBe(false);
    expect(component.navItems().map(i => i.route)).toEqual(['/admin/routes']);
    expect(component.mobileMoreItems()).toHaveLength(0);
    const moreBtn = fixture.nativeElement.querySelector('.rb-dock-more') as HTMLButtonElement | null;
    expect(moreBtn).not.toBeNull();
    expect(moreBtn?.textContent?.trim()).toBe('Cuenta');
  });

  it('oculta el dock cuando un campo de texto recibe foco (protección teclado iOS) pero no con checkbox', () => {
    const { component } = setup('Owner');
    const textInput = document.createElement('input');
    textInput.type = 'text';
    component.onDocumentFocusIn({ target: textInput } as unknown as FocusEvent);
    expect(component.keyboardOpen()).toBe(true);

    component.keyboardOpen.set(false);
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    component.onDocumentFocusIn({ target: checkbox } as unknown as FocusEvent);
    expect(component.keyboardOpen()).toBe(false);
  });
});
