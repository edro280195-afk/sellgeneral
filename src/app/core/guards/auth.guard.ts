import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (route, state) => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const isBuyerPortalMode = typeof localStorage !== 'undefined' &&
        localStorage.getItem('nenis_portal_mode') === 'buyer';

    if (!auth.isLoggedIn()) {
        if (isBuyerPortalMode && (state.url === '/admin' || state.url === '/')) {
            return router.parseUrl('/mis-compras');
        }
        return router.parseUrl('/login');
    }

    // Si el Account autenticado no tiene memberships:
    // - Si entró desde el portal de clientas (/mis-compras), abrir su portal.
    // - De lo contrario, mandarlo al wizard de registro de tienda (/onboarding).
    if (!auth.hasOwnerMembership() && !auth.memberships().some(m => m.role === 'Driver' || m.role === 'Scaner')) {
        if (isBuyerPortalMode) {
            return router.parseUrl('/mis-compras');
        }
        return router.parseUrl('/onboarding');
    }

    const role = auth.currentRole();
    const url = state.url;

    if (role === 'Driver' && !url.startsWith('/admin/routes')) {
        return router.parseUrl('/admin/routes');
    }

    return true;
};
