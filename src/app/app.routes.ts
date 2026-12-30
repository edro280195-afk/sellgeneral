import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { subscriptionGuard } from './core/guards/subscription.guard';

export const routes: Routes = [
    {
        path: 'login',
        loadComponent: () => import('./features/auth/login/login.component').then(m => m.LoginComponent)
    },
    {
        path: 'onboarding',
        loadComponent: () => import('./features/auth/onboarding/onboarding.component').then(m => m.OnboardingComponent)
    },
    {
        path: 'tanda-view/:token',
        loadComponent: () => import('./features/client/tanda-view/tanda-view.component').then(m => m.TandaViewComponent)
    },
    {
        path: ':storeSlug/tanda-view/:token',
        loadComponent: () => import('./features/client/tanda-view/tanda-view.component').then(m => m.TandaViewComponent)
    },
    {
        path: 'admin',
        loadComponent: () => import('./features/admin/layout/layout.component').then(m => m.LayoutComponent),
        canActivate: [authGuard],
        children: [
            {
                path: '',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/dashboard/dashboard.component').then(m => m.DashboardComponent)
            },
            {
                path: 'orders',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/orders/orders.component').then(m => m.OrdersComponent)
            },
            {
                path: 'orders/cash-sales',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/orders/cash-sales/cash-sales.component').then(m => m.CashSalesComponent)
            },
            {
                path: 'order-consolidations',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/orders/order-consolidations/order-consolidations.component').then(m => m.OrderConsolidationsComponent)
            },
            {
                path: 'capture',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/orders/capture-order/capture-order').then(m => m.CaptureOrderComponent)
            },
            {
                path: 'send-links',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/orders/send-links/send-links.component').then(m => m.SendLinksComponent)
            },
            {
                path: 'clients',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/clients/clients.component').then(m => m.ClientsComponent)
            },
            {
                path: 'clients/duplicates',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/clients/duplicates/duplicates.component').then(m => m.ClientsDuplicatesComponent)
            },
            {
                path: 'clients/:id',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/clients/client-profile/client-profile.component').then(m => m.ClientProfileComponent)
            },
            {
                path: 'routes',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/routes/routes.component').then(m => m.RoutesComponent)
            },
            {
                path: 'routes/new',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/routes/route-builder/route-builder.component').then(m => m.RouteBuilderComponent)
            },
            {
                path: 'routes/:id/edit',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/routes/route-builder/route-builder.component').then(m => m.RouteBuilderComponent)
            },
            {
                path: 'inventory',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/inventory/inventory.component').then(m => m.InventoryComponent)
            },
            {
                path: 'inventory/:id',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/inventory/inventory.component').then(m => m.InventoryComponent)
            },
            {
                path: 'labels',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/labels/labels.component').then(m => m.LabelsComponent)
            },
            {
                path: 'suppliers',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/suppliers/suppliers.component').then(m => m.SuppliersComponent)
            },
            {
                path: 'reports',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/reports/reports.component').then(m => m.ReportsComponent)
            },
            {
                path: 'notifications',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/notifications/notifications.component').then(m => m.NotificationsComponent)
            },
            {
                path: 'settings',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/settings/settings.component').then(m => m.SettingsComponent)
            },
            {
                path: 'tandas',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/tandas/tandas.component').then(m => m.TandasComponent)
            },
            {
                path: 'tandas/:id',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/tandas/tanda-detail.component').then(m => m.TandaDetailComponent)
            },
            {
                path: 'raffles',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/raffles/raffles.component').then(m => m.RafflesComponent)
            },
            {
                path: 'raffles/:id',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/raffles/raffle-detail/raffle-detail.component').then(m => m.RaffleDetailComponent)
            },
            {
                path: 'ruletas',
                canActivate: [subscriptionGuard],
                loadComponent: () => import('./features/admin/ruletas/ruletas.component').then(m => m.RuletasComponent)
            },
            {
                path: 'subscription',
                loadComponent: () => import('./features/admin/subscription/subscription.component').then(m => m.SubscriptionComponent)
            },
            {
                path: 'subscription/checkout',
                loadComponent: () => import('./features/admin/subscription/checkout/subscription-checkout.component').then(m => m.SubscriptionCheckoutComponent)
            },
        ]
    },

    {
        path: 'mis-compras',
        loadComponent: () => import('./features/buyer/buyer-portal.component').then(m => m.BuyerPortalComponent)
    },
    {
        path: 'pedido/:token',
        loadComponent: () => import('./features/client/order-view/order-view.component').then(m => m.OrderViewComponent)
    },
    {
        path: 'o/:token',
        loadComponent: () => import('./features/client/order-view/order-view.component').then(m => m.OrderViewComponent)
    },
    {
        path: ':storeSlug/pedido/:token',
        loadComponent: () => import('./features/client/order-view/order-view.component').then(m => m.OrderViewComponent)
    },
    {
        path: ':storeSlug/o/:token',
        loadComponent: () => import('./features/client/order-view/order-view.component').then(m => m.OrderViewComponent)
    },
    {
        path: 'repartidor/:token',
        loadComponent: () => import('./features/driver/route-view/route-view.component').then(m => m.RouteViewComponent)
    },
    {
        path: ':storeSlug/repartidor/:token',
        loadComponent: () => import('./features/driver/route-view/route-view.component').then(m => m.RouteViewComponent)
    },
    { path: '', redirectTo: '/admin', pathMatch: 'full' },
    { path: '**', redirectTo: '/admin' }
];
