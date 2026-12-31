import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ThemeService } from '../../../../core/services/theme.service';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import confetti from 'canvas-confetti';
import { BusinessBootstrapService } from '../../../../core/services/business-bootstrap.service';
import { SubscriptionService } from '../../../../core/services/subscription.service';
import { MercadoPagoBrickService } from '../../../../core/services/mercadopago-brick.service';
import { ToastService } from '../../../../core/services/toast.service';
import {
    CreatePreapprovalRequest,
    PeriodicityName,
    PlanTierName,
    PreapprovalSummaryDto,
    SubscriptionPricingDto,
} from '../../../../core/models';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';

type PeriodicityKey = 'monthly' | 'quarterly' | 'annual';
type CheckoutStatus = 'loading' | 'ready' | 'submitting' | 'success' | 'error';

const VALID_PLANS: PlanTierName[] = ['Básico', 'Pro', 'Elite'];
const VALID_PERIODICITIES: PeriodicityKey[] = ['monthly', 'quarterly', 'annual'];

const FORM_ID = 'mp-checkout-card-form';
const INPUTS = {
    cardNumber: 'mp-checkout-cardNumber',
    expirationDate: 'mp-checkout-expirationDate',
    securityCode: 'mp-checkout-securityCode',
    cardholderName: 'mp-checkout-cardholderName',
    issuer: 'mp-checkout-issuer',
    installments: 'mp-checkout-installments',
};

@Component({
    selector: 'app-subscription-checkout',
    imports: [DecimalPipe, FormsModule, RouterLink, AppIconComponent],
    template: `
        <div class="checkout-page min-w-0 space-y-6 pb-12">
            <header class="checkout-header">
                <a routerLink="/admin/subscription" class="back-link">
                    <app-icon name="arrow-left" [size]="15" /> Volver a "Mi Plan"
                </a>
                <div class="page-title-group mt-2">
                    <div class="icon-tile" aria-hidden="true">
                        <app-icon name="credit-card" [size]="22" />
                    </div>
                    <div>
                        <p class="page-eyebrow">Suscripción segura</p>
                        <h1 class="checkout-title">{{ isRecovery() ? 'Actualizar tu tarjeta' : 'Activar tu plan' }}</h1>
                        <p class="checkout-sub">
                            @if (isRecovery()) {
                                Mercado Pago actualizará la tarjeta de tu suscripción. Tu acceso volverá cuando confirme el cobro pendiente.
                            } @else {
                                Tu tarjeta la procesa Mercado Pago; Neni's App no guarda el número ni el código de seguridad. Puedes cancelar cuando quieras.
                            }
                        </p>
                    </div>
                </div>
            </header>

            <div class="checkout-grid">
                <!-- ── RESUMEN ── -->
                <aside class="summary card-coquette p-6">
                    <p class="text-pink-600 text-xs font-extrabold uppercase tracking-widest">Resumen</p>

                    <div class="summary-plan">
                        <p class="summary-name">{{ plan() }}</p>
                        <p class="summary-tagline">{{ planTagline() }}</p>
                    </div>

                    <div class="summary-row">
                        <span>Periodicidad</span>
                        <select
                            class="summary-select"
                            [ngModel]="periodicity()"
                            (ngModelChange)="setPeriodicity($event)"
                            [disabled]="isRecovery() || status() === 'submitting' || status() === 'success'">
                            @for (p of periodicities; track p.key) {
                                <option [value]="p.key">{{ p.label }}</option>
                            }
                        </select>
                    </div>

                    <div class="summary-row">
                        <span>{{ isRecovery() ? 'Cargo recurrente' : 'Primer cargo' }}</span>
                        <strong class="summary-amount">
                            &#36;{{ price() | number: '1.2-2' }} MXN
                        </strong>
                    </div>

                    @if (savings() > 0) {
                        <p class="summary-save">
                            Estás ahorrando &#36;{{ savings() | number: '1.2-2' }}
                            vs. pagar mes a mes.
                        </p>
                    }

                    <ul class="summary-features">
                        @for (f of featuresFor(plan()); track f.key) {
                            <li [class.feat-off]="!f.enabled">
                                <app-icon [name]="f.icon" [size]="15" class="feat-icon" />
                                <span>{{ f.label }}</span>
                            </li>
                        }
                    </ul>
                </aside>

                <!-- ── FORMULARIO ── -->
                <section class="pay card-coquette p-6">
                    @if (status() === 'success') {
                        <div class="success-card">
                            <div class="success-icon icon-tile icon-tile-lg mx-auto" aria-hidden="true">
                                <app-icon name="sparkles" [size]="30" />
                            </div>
                            <p class="success-eyebrow">
                                {{ isRecovery() ? 'Tarjeta actualizada' : 'Solicitud registrada' }}
                            </p>
                            <h2 class="success-title">
                                {{ isRecovery() ? 'Mercado Pago recibió tu nueva tarjeta.' : 'Tu plan ' + plan() + ' espera la confirmación del primer cobro.' }}
                            </h2>
                            <p class="success-sub">
                                @if (isRecovery()) {
                                    El acceso se reactiva cuando Mercado Pago confirme el cobro pendiente.
                                } @else {
                                    Tu cuenta se activa cuando Mercado Pago confirme el primer cobro. Revisa su estado en Mi Plan.
                                }
                            </p>
                            <div class="success-actions">
                                <a routerLink="/admin/subscription" class="success-secondary">
                                    Ver estado de suscripción
                                </a>
                            </div>
                        </div>
                    } @else {
                        <p class="text-pink-600 text-xs font-extrabold uppercase tracking-widest">Pago</p>
                        <h2 class="pay-title">Datos de facturación</h2>
                        <p class="pay-sub">
                            MercadoPago tokeniza tu tarjeta en su servidor. Nosotros solo recibimos
                            un token de un solo uso.
                        </p>

                        <div class="field">
                            <label for="mp-checkout-cardholderEmail">Email del titular</label>
                            <input
                                id="mp-checkout-cardholderEmail"
                                type="email"
                                class="text-input"
                                placeholder="donde@recibes.com"
                                [ngModel]="payerEmail()"
                                (ngModelChange)="payerEmail.set($event)"
                                [disabled]="status() === 'submitting'"
                                autocomplete="email" />
                            <p class="field-hint">
                                Aquí te llega el comprobante de Mercado Pago.
                            </p>
                        </div>

                        <p class="text-pink-600 text-xs font-extrabold uppercase tracking-widest mt-2">
                            Tarjeta
                        </p>

                        @if (status() === 'loading') {
                            <div class="brick-loading" aria-live="polite">
                                <div class="shimmer h-12 rounded-xl mb-3"></div>
                                <div class="shimmer h-12 rounded-xl mb-3"></div>
                                <div class="shimmer h-12 rounded-xl mb-3"></div>
                                <p class="text-pink-700 text-sm mt-2">
                                    Cargando formulario de pago seguro...
                                </p>
                            </div>
                        }
                        @if (loadError(); as e) {
                            <div class="brick-error">
                                <p class="font-bold text-pink-900">No pudimos cargar el pago</p>
                                <p class="text-sm">{{ e }}</p>
                                <button
                                    type="button"
                                    class="btn-coquette mt-3 px-4 py-2 rounded-xl bg-pink-600 text-white"
                                    (click)="mountBrick()">
                                    Reintentar
                                </button>
                            </div>
                        }
                        <form
                            [id]="FORM_ID"
                            class="brick-form"
                            [class.brick-form-hidden]="status() === 'loading' || status() === 'error'"
                            [attr.aria-hidden]="status() === 'loading' || status() === 'error' ? 'true' : null"
                            (submit)="$event.preventDefault()">
                            <div class="brick-row">
                                <div [id]="INPUTS.cardNumber" class="brick-cell"></div>
                            </div>
                            <div class="brick-row brick-row-2">
                                <div [id]="INPUTS.expirationDate" class="brick-cell"></div>
                                <div [id]="INPUTS.securityCode" class="brick-cell"></div>
                            </div>
                            <div class="brick-row">
                                <div [id]="INPUTS.cardholderName" class="brick-cell"></div>
                            </div>
                            <div class="brick-row brick-row-2">
                                <div [id]="INPUTS.issuer" class="brick-cell"></div>
                                <div [id]="INPUTS.installments" class="brick-cell"></div>
                            </div>
                        </form>

                        @if (status() !== 'error') {
                            <button
                                type="button"
                                class="btn-coquette pay-cta"
                                [disabled]="status() === 'submitting' || !cardForm()"
                                (click)="submit()">
                                @if (status() === 'submitting') {
                                    Procesando pago...
                                } @else {
                                    <app-icon name="lock" [size]="16" />
                                    {{ isRecovery() ? 'Actualizar tarjeta' : 'Continuar con el pago' }}
                                }
                            </button>

                            <p class="pay-foot">
                                @if (isRecovery()) {
                                    Mercado Pago guarda la tarjeta y reanuda los intentos de cobro. Neni's App no recibe los datos de la tarjeta.
                                } @else {
                                    Al continuar autorizas el cargo recurrente. Puedes cancelar cuando quieras; la tarjeta la procesa Mercado Pago.
                                }
                            </p>
                        }
                    }
                </section>
            </div>
        </div>
    `,
    styles: [`
        :host { display: block; min-width: 0; font-family: var(--font-body, 'Quicksand', sans-serif); }
        .checkout-page { min-width: 0; color: var(--nenis-ink, #5a2645); }
        .checkout-header { display: grid; gap: .35rem; }
        .checkout-title { margin: 0; font-family: var(--font-headings, 'Quicksand', sans-serif); font-size: clamp(1.6rem, 3.2vw, 2.2rem); font-weight: 800; color: var(--nenis-ink-strong, #831843); line-height: 1.15; }
        .checkout-sub { margin: .3rem 0 0; color: var(--nenis-muted, #93627e); font-size: .88rem; font-weight: 600; max-width: 42rem; }
        .back-link { display: inline-flex; align-items: center; gap: .35rem; color: #be185d; text-decoration: none; font-size: .84rem; font-weight: 700; width: fit-content; }
        .back-link:hover { text-decoration: underline; }
        .checkout-grid { display: grid; min-width: 0; grid-template-columns: minmax(0, 360px) minmax(0, 1fr); gap: 1.5rem; align-items: start; }
        .summary { background: linear-gradient(135deg, #fff5f8, #fdf2f8); border: 1px solid var(--nenis-border, rgba(239,190,215,.65)); position: sticky; top: 1rem; }
        .summary-plan { margin-top: .5rem; }
        .summary-name { font-family: var(--font-headings); font-size: 1.95rem; color: #831843; font-weight: 900; line-height: 1; }
        .summary-tagline { color: var(--nenis-muted, #93627e); font-size: .84rem; font-weight: 600; margin-top: .3rem; }
        .summary-row { display: flex; justify-content: space-between; align-items: center; padding: .65rem 0; border-top: 1px solid rgba(244,114,182,.18); color: #831843; font-size: .88rem; font-weight: 600; }
        .summary-select { background: #fff; border: 1.5px solid #f9a8d4; color: #9d174d; padding: .42rem .65rem; border-radius: .7rem; font: 700 .84rem var(--font-body); }
        .summary-amount { font-family: var(--font-headings); font-size: 1.45rem; color: #be185d; }
        .summary-save { color: #15803d; background: #dcfce7; padding: .5rem .75rem; border-radius: .65rem; font-size: .8rem; font-weight: 700; margin-top: .5rem; }
        .summary-features { list-style: none; padding: 0; margin: 1rem 0 0; display: flex; flex-direction: column; gap: .45rem; }
        .summary-features li { display: flex; align-items: center; gap: .5rem; font-size: .84rem; font-weight: 600; color: #5a2645; }
        .feat-off { opacity: .48; text-decoration: line-through; }
        .feat-icon { color: #db2777; }
        .pay { background: var(--nenis-surface, rgba(255,252,254,.96)); }
        .pay-title { font-family: var(--font-headings); color: #831843; font-size: 1.35rem; font-weight: 800; margin: .25rem 0; }
        .pay-sub { color: var(--nenis-muted, #93627e); font-size: .84rem; font-weight: 600; margin: 0 0 1rem; }
        .field { margin-bottom: .75rem; }
        .field label { display: block; font-weight: 700; color: #831843; font-size: .8rem; margin-bottom: .3rem; }
        .text-input { width: 100%; padding: .72rem .9rem; border: 1.5px solid #fbcfe8; border-radius: .85rem; font: 600 .94rem var(--font-body); color: #5a2645; background: #fff; }
        .text-input:focus { outline: none; border-color: #ec4899; box-shadow: 0 0 0 3px rgba(236,72,153,.15); }
        .field-hint { color: var(--nenis-muted, #93627e); font-size: .75rem; font-weight: 600; margin: .3rem 0 0; }
        .brick-form { display: flex; flex-direction: column; gap: .6rem; margin-top: .5rem; }
        .brick-form-hidden { visibility: hidden; }
        .brick-row { display: flex; gap: .6rem; }
        .brick-row-2 > .brick-cell { flex: 1; }
        .brick-cell { width: 100%; min-width: 0; min-height: 48px; padding: .5rem .6rem; border: 1.5px solid #fbcfe8; border-radius: .8rem; background: #fff; }
        .brick-cell:focus-within { border-color: #ec4899; box-shadow: 0 0 0 3px rgba(236,72,153,.15); }
        .brick-loading { margin: .5rem 0; }
        .brick-error { background: #fff1f2; border: 1px solid #fecdd3; border-radius: .85rem; padding: .9rem 1rem; color: #9f1239; margin: .5rem 0; }
        .pay-cta { width: 100%; background: linear-gradient(135deg, #f472b6, #ec4899, #db2777); color: #fff; border: none; padding: .9rem 1.2rem; border-radius: 999px; font-weight: 800; font-size: .96rem; margin-top: 1rem; box-shadow: 0 12px 24px -10px rgba(190,24,93,.5); }
        .pay-cta:disabled { opacity: .6; cursor: not-allowed; box-shadow: none; }
        .pay-foot { color: var(--nenis-muted, #93627e); font-size: .76rem; font-weight: 600; margin: .75rem 0 0; line-height: 1.5; }
        .success-card { text-align: center; padding: 1.5rem 1rem; }
        .success-icon { margin-bottom: .75rem; animation: pop .55s cubic-bezier(.34,1.56,.64,1); }
        .success-eyebrow { color: #16a34a; font-weight: 800; font-size: .72rem; letter-spacing: .18em; text-transform: uppercase; }
        .success-title { font-family: var(--font-headings); color: #831843; font-size: 1.55rem; font-weight: 800; margin: .45rem 0; }
        .success-sub { color: var(--nenis-muted, #93627e); font-size: .88rem; font-weight: 600; }
        .success-actions { display: flex; gap: .6rem; justify-content: center; flex-wrap: wrap; margin-top: 1.25rem; }
        .success-primary { background: linear-gradient(135deg, #ec4899, #be185d); color: #fff; padding: .7rem 1.25rem; border-radius: 999px; font-weight: 800; text-decoration: none; }
        .success-secondary { color: #9d174d; padding: .7rem 1.1rem; border-radius: 999px; border: 1.5px solid #f9a8d4; text-decoration: none; font-weight: 700; }
        @media (max-width: 900px) { .checkout-grid { grid-template-columns: 1fr; } .summary { position: static; top: auto; } }
        @media (max-width: 640px) { .checkout-page { padding-bottom: calc(1rem + env(safe-area-inset-bottom)); } .checkout-grid { grid-template-columns: minmax(0, 1fr); gap: 1rem; } .checkout-title { font-size: 1.65rem; overflow-wrap: anywhere; } .summary, .pay { min-width: 0; padding: 1rem; } .summary-row { flex-wrap: wrap; gap: .4rem; } .summary-amount { font-size: 1.25rem; } .brick-row, .brick-row-2 { min-width: 0; } .brick-row-2 { flex-wrap: wrap; } .brick-row-2 > .brick-cell { flex: 1 1 calc(50% - .3rem); } .success-actions { align-items: stretch; flex-direction: column; } .success-primary, .success-secondary { min-height: 44px; display: inline-flex; align-items: center; justify-content: center; } }
        @media (max-width: 359px) { .brick-row-2 > .brick-cell { flex-basis: 100%; } }
        @keyframes pop { from { transform: scale(.5); opacity: 0; } to { transform: scale(1); opacity: 1; } }
    `],
})
export class SubscriptionCheckoutComponent implements OnInit, OnDestroy {
    protected readonly FORM_ID = FORM_ID;
    protected readonly INPUTS = INPUTS;

    private route = inject(ActivatedRoute);
    private router = inject(Router);
    private subs = inject(SubscriptionService);
    private mp = inject(MercadoPagoBrickService);
    private toast = inject(ToastService);
    private bootstrap = inject(BusinessBootstrapService);
    private theme = inject(ThemeService);

    protected readonly periodicities: { key: PeriodicityKey; label: string }[] = [
        { key: 'monthly', label: 'Mensual' },
        { key: 'quarterly', label: 'Trimestral' },
        { key: 'annual', label: 'Anual' },
    ];

    protected plan = signal<PlanTierName>('Pro');
    protected periodicity = signal<PeriodicityKey>('monthly');
    protected isRecovery = signal(false);
    protected pricing = signal<SubscriptionPricingDto | null>(null);
    protected pricingError = signal<string | null>(null);
    protected payerEmail = signal<string>('');

    protected status = signal<CheckoutStatus>('loading');
    protected loadError = signal<string | null>(null);
    protected result = signal<PreapprovalSummaryDto | null>(null);
    protected cardForm = signal<import('../../../../core/services/mercadopago-brick.service').MercadoPagoCardFormInstance | null>(null);

    protected currentPlan = computed(() =>
        this.pricing()?.plans.find(p => p.planTier === this.plan()) ?? null,
    );

    protected price = computed(() => {
        const p = this.currentPlan();
        if (!p) return 0;
        switch (this.periodicity()) {
            case 'quarterly': return p.quarterlyPrice;
            case 'annual': return p.annualPrice;
            default: return p.monthlyPrice;
        }
    });

    protected savings = computed(() => {
        const p = this.currentPlan();
        if (!p) return 0;
        const full = p.monthlyPrice * (this.periodicity() === 'quarterly' ? 3 : 12);
        return Math.max(0, full - this.price());
    });

    ngOnInit(): void {
        const params = this.route.snapshot.queryParamMap;
        this.isRecovery.set(params.get('mode') === 'recover');
        const plan = (params.get('plan') ?? 'Pro') as PlanTierName;
        const periodicity = this.isRecovery()
            ? this.bootstrap.subscriptionPeriodicity()
            : (params.get('periodicity') ?? 'monthly') as PeriodicityKey;

        if (!VALID_PLANS.includes(plan)) {
            this.toast.error('Plan no válido.');
            this.router.navigate(['/admin/subscription']);
            return;
        }
        if (!VALID_PERIODICITIES.includes(periodicity)) {
            this.toast.error('Periodicidad no válida.');
            this.router.navigate(['/admin/subscription']);
            return;
        }

        this.plan.set(plan);
        this.periodicity.set(periodicity as PeriodicityKey);

        this.loadPricing();
        this.mountBrick();
    }

    ngOnDestroy(): void {
        this.unmountBrick();
    }

    protected setPeriodicity(key: PeriodicityKey): void {
        this.periodicity.set(key);
    }

    protected planTagline(): string {
        switch (this.plan()) {
            case 'Básico': return 'Para empezar a vender y entregar.';
            case 'Pro': return `El plan que usa ${this.theme.name() || "Neni's App"}. Todo lo importante.`;
            case 'Elite': return 'Herramientas avanzadas para tus rutas y soporte prioritario.';
            default: return '';
        }
    }

    protected featuresFor(plan: PlanTierName) {
        const rank: Record<string, number> = { 'Básico': 1, Pro: 2, Elite: 3 };
        const planRank = rank[plan] ?? 0;
        return this.bootstrap.featureCatalog().map(f => ({
            ...f,
            enabled: (rank[f.requiredPlan] ?? 0) <= planRank,
        }));
    }

    private loadPricing(): void {
        this.subs.getPricing().subscribe({
            next: pricing => this.pricing.set(pricing),
            error: err =>
                this.pricingError.set(
                    err?.error?.message || 'No se pudo cargar el precio del plan.',
                ),
        });
    }

    protected async mountBrick(): Promise<void> {
        this.status.set('loading');
        this.loadError.set(null);
        this.unmountBrick();

        try {
            await this.mp.load();
            // Espera un frame para que el DOM tenga los placeholders
            await new Promise(r => setTimeout(r, 50));
            const form = this.mp.cardForm({
                amount: this.price().toFixed(2),
                form: {
                    id: FORM_ID,
                    cardNumber: { id: INPUTS.cardNumber, placeholder: 'Número de tarjeta' },
                    expirationDate: { id: INPUTS.expirationDate, placeholder: 'MM/AA' },
                    securityCode: { id: INPUTS.securityCode, placeholder: 'CVV' },
                    cardholderName: {
                        id: INPUTS.cardholderName,
                        placeholder: 'Nombre como aparece en la tarjeta',
                    },
                    issuer: { id: INPUTS.issuer, placeholder: 'Banco emisor' },
                    installments: { id: INPUTS.installments, placeholder: 'Cuotas' },
                },
                callbacks: {
                    onFormMounted: (err: unknown) => {
                        if (err) {
                            console.error('[MP] brick mount error', err);
                            this.loadError.set(
                                'Mercado Pago no pudo iniciar el formulario de pago. Recarga la página.',
                            );
                            this.status.set('error');
                        } else {
                            this.status.set('ready');
                        }
                    },
                    onFetching: () => () => undefined,
                },
            });
            this.cardForm.set(form);
        } catch (err: any) {
            console.error('[MP] error al cargar el brick', err);
            this.loadError.set(
                err?.error?.message ||
                err?.message ||
                'No se pudo cargar el formulario de pago.',
            );
            this.status.set('error');
        }
    }

    private unmountBrick(): void {
        const form = this.cardForm();
        if (form) {
            try { form.unmount(); } catch { /* ignore */ }
            this.cardForm.set(null);
        }
    }

    protected submit(): void {
        const form = this.cardForm();
        if (!form) {
            this.toast.show('Espera a que cargue el formulario de pago.', 'warning');
            return;
        }
        const email = (this.payerEmail() || '').trim();
        if (!email || !email.includes('@')) {
            this.toast.show('Necesitamos un email válido para el comprobante.', 'warning');
            return;
        }
        const data = form.getCardFormData() as {
            token?: string;
            paymentMethodId?: string;
        };
        if (!data.token) {
            this.toast.show('Completa los datos de tu tarjeta.', 'warning');
            return;
        }

        this.status.set('submitting');
        const req: CreatePreapprovalRequest = {
            planTier: this.plan(),
            periodicity: this.periodicity() as PeriodicityName,
            payerEmail: email,
            cardTokenId: data.token,
        };

        this.subs.createPreapproval(req).subscribe({
            next: summary => {
                this.result.set(summary);
                this.status.set('success');
                this.unmountBrick();
                if (!this.isRecovery()) this.celebrate();
                this.bootstrap.refresh();
                if (this.isRecovery()) {
                    this.toast.success('Tarjeta actualizada. Mercado Pago confirmará el cobro pendiente.');
                }
            },
            error: err => {
                this.status.set('ready');
                const message =
                    err?.error?.message ||
                    err?.message ||
                    'No pudimos procesar el pago. Revisa los datos e inténtalo de nuevo.';
                this.toast.show(message, 'error');
            },
        });
    }

    private celebrate(): void {
        try {
            const duration = 1500;
            const animationEnd = Date.now() + duration;
            const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 9999 };
            const randomInRange = (min: number, max: number) =>
                Math.random() * (max - min) + min;

            const interval = window.setInterval(() => {
                const timeLeft = animationEnd - Date.now();
                if (timeLeft <= 0) {
                    clearInterval(interval);
                    return;
                }
                const particleCount = 50 * (timeLeft / duration);
                confetti({
                    ...defaults,
                    particleCount,
                    origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
                    colors: ['#ec4899', '#f9a8d4', '#be185d', '#fbcfe8', '#fff'],
                });
                confetti({
                    ...defaults,
                    particleCount,
                    origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
                    colors: ['#ec4899', '#f9a8d4', '#be185d', '#fbcfe8', '#fff'],
                });
            }, 250);
        } catch (e) {
            console.warn('[checkout] confetti no se pudo lanzar', e);
        }
    }
}
