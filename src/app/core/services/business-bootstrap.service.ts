import { Injectable, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { tap, catchError, of } from 'rxjs';
import { BrandService } from './brand.service';
import { SubscriptionService } from './subscription.service';
import { BusinessMeDto, PeriodicityName, SubscriptionAccountStateDto } from '../models';

const FEATURE_LABELS: Record<string, { label: string; icon: string; plan: 'Básico' | 'Pro' | 'Elite' }> = {
    ManualOrders: { label: 'Pedidos manuales', icon: 'file-text', plan: 'Básico' },
    ClientDirectory: { label: 'Directorio de clientas', icon: 'users', plan: 'Básico' },
    PublicTrackingLink: { label: 'Link público de rastreo', icon: 'link', plan: 'Básico' },
    OrderStatusPush: { label: 'Notificaciones push de pedido', icon: 'bell', plan: 'Básico' },
    ClientAccount: { label: 'Cuenta para la clienta', icon: 'wallet', plan: 'Básico' },
    Loyalty: { label: 'RegiPuntos / Lealtad', icon: 'heart', plan: 'Básico' },
    TandasRaffles: { label: 'Tandas y sorteos', icon: 'repeat', plan: 'Pro' },
    Pos: { label: 'Punto de venta', icon: 'shopping-cart', plan: 'Pro' },
    LabelPrinting: { label: 'Inventario y etiquetas', icon: 'tag', plan: 'Pro' },
    VipDrops: { label: 'Lanzamientos VIP', icon: 'crown', plan: 'Pro' },
    TrafficRouteOptimization: { label: 'Optimización de rutas con tráfico', icon: 'route', plan: 'Elite' },
    Exports: { label: 'Exportar reportes', icon: 'download', plan: 'Elite' },
    PrioritySupport: { label: 'Soporte prioritario', icon: 'life-buoy', plan: 'Elite' },
};

export interface FeatureDescriptor {
    key: string;
    label: string;
    icon: string;
    requiredPlan: 'Básico' | 'Pro' | 'Elite';
    enabled: boolean;
}

@Injectable({ providedIn: 'root' })
export class BusinessBootstrapService {
    private brand = inject(BrandService);
    private subs = inject(SubscriptionService);

    private _me = signal<BusinessMeDto | null>(null);
    private _state = signal<SubscriptionAccountStateDto | null>(null);
    private _loaded = signal(false);
    private _loading = signal(false);
    private _error = signal<string | null>(null);

    readonly me = this._me.asReadonly();
    readonly subscription = this._state.asReadonly();
    readonly loaded = this._loaded.asReadonly();
    readonly loading = this._loading.asReadonly();
    readonly error = this._error.asReadonly();
    readonly accessCheckSettled = computed(
        () => this._loaded() || (!this._loading() && this._error() !== null),
    );

    readonly features = computed(() => this._me()?.features ?? []);
    readonly isLocked = computed(() => this._state()?.isLocked ?? false);
    readonly accessLevel = computed(() => this._state()?.accessLevel ?? 'BillingOnly');
    readonly isReadOnly = computed(() => this.accessLevel() === 'ReadOnly');
    readonly hoursUntilNextRestriction = computed(
        () => this._state()?.hoursUntilNextRestriction ?? null,
    );
    readonly nextRestrictionAt = computed(
        () => this._state()?.nextRestrictionAt ?? null,
    );
    readonly hasRecoverablePreapproval = computed(
        () => this._state()?.hasRecoverablePreapproval ?? false,
    );
    readonly subscriptionPeriodicity = computed<PeriodicityName>(() => {
        switch (this._state()?.subscriptionPeriodMonths) {
            case 3: return 'quarterly';
            case 12: return 'annual';
            default: return 'monthly';
        }
    });
    readonly effectivePlan = computed(() => this._state()?.effectivePlan ?? 'Bloqueado');
    readonly planTier = computed(() => this._state()?.planTier ?? 'Bloqueado');
    readonly subscriptionStatus = computed(
        () => this._state()?.subscriptionStatus ?? 'Expired',
    );
    readonly trialEndsAt = computed(() => this._state()?.trialEndsAt ?? null);
    readonly currentPeriodEndsAt = computed(() => this._state()?.currentPeriodEndsAt ?? null);
    readonly pendingPlanTier = computed(() => this._state()?.pendingPlanTier ?? null);
    readonly pendingPlanEffectiveAt = computed(
        () => this._state()?.pendingPlanEffectiveAt ?? null,
    );
    readonly daysLeft = computed(() => this._state()?.daysLeft ?? 0);
    readonly pastDueGraceDays = computed(() => this._state()?.pastDueGraceDays ?? 0);

    readonly featureCatalog = computed<FeatureDescriptor[]>(() => {
        const enabled = new Set(this.features());
        return Object.entries(FEATURE_LABELS)
            .map(([key, info]) => ({
                key,
                label: info.label,
                icon: info.icon,
                requiredPlan: info.plan,
                enabled: enabled.has(key),
            }))
            .sort((a, b) => {
                const order: Record<string, number> = { 'Básico': 1, Pro: 2, Elite: 3 };
                return (order[a.requiredPlan] ?? 99) - (order[b.requiredPlan] ?? 99);
            });
    });

    load(force = false): void {
        if (this._loading()) return;
        if (this._loaded() && !force) return;
        this._loading.set(true);
        this._error.set(null);

        forkJoin({
            me: this.brand.getMe(),
            state: this.subs.getAccountStatus(),
        })
            .pipe(
                tap(({ me, state }) => {
                    this._me.set(me);
                    this._state.set(state);
                    this._loaded.set(true);
                }),
                catchError(err => {
                    this._error.set(
                        err?.error?.message ||
                        'No se pudo cargar el estado del negocio. Intenta de nuevo.',
                    );
                    return of(null);
                }),
            )
            .subscribe({
                complete: () => this._loading.set(false),
            });
    }

    refresh(): void {
        this._loaded.set(false);
        this.load(true);
    }

    applyMe(me: BusinessMeDto, state: SubscriptionAccountStateDto): void {
        this._me.set(me);
        this._state.set(state);
        this._loaded.set(true);
    }

    reset(): void {
        this._me.set(null);
        this._state.set(null);
        this._loaded.set(false);
        this._loading.set(false);
        this._error.set(null);
    }

    hasFeature(feature: string): boolean {
        return this.features().includes(feature);
    }
}
