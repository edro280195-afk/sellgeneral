import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe, NgClass } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { BusinessBootstrapService } from '../../../core/services/business-bootstrap.service';
import { SubscriptionService } from '../../../core/services/subscription.service';
import { ToastService } from '../../../core/services/toast.service';
import {
    PeriodicityName,
    PlanTierName,
    SubscriptionPlanPriceDto,
    SubscriptionPricingDto,
} from '../../../core/models';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../../shared/components/app-icon/app-icon.registry';

type PeriodicityKey = 'monthly' | 'quarterly' | 'annual';

interface PeriodicityOption {
    key: PeriodicityKey;
    label: string;
    description: string;
    badge?: string;
}

interface PlanTheme {
    icon: AppIconName;
    accent: string;
    soft: string;
    tagline: string;
}

const PERIODICITIES: PeriodicityOption[] = [
    {
        key: 'monthly',
        label: 'Mensual',
        description: 'Cobro cada mes, sin compromiso.',
    },
    {
        key: 'quarterly',
        label: 'Trimestral',
        description: 'Paga 3 meses juntos.',
        badge: 'Ahorra 10%',
    },
    {
        key: 'annual',
        label: 'Anual',
        description: 'Paga los 12 meses del año.',
        badge: 'Ahorra 20%',
    },
];

const PLAN_THEMES: Record<string, PlanTheme> = {
    'Básico': {
        icon: 'sprout',
        accent: '#7c3aed',
        soft: '#f5f3ff',
        tagline: 'Para empezar a vender y entregar.',
    },
    'Pro': {
        icon: 'heart',
        accent: '#db2777',
        soft: '#fdf2f8',
        tagline: 'El favorito. Todo lo que necesita tu tienda.',
    },
    'Elite': {
        icon: 'crown',
        accent: '#b45309',
        soft: '#fffbeb',
        tagline: 'Más herramientas para rutas y soporte prioritario.',
    },
};

@Component({
    selector: 'app-subscription',
    imports: [DatePipe, DecimalPipe, NgClass, RouterLink, AppIconComponent],
    template: `
        <div class="sub-page space-y-8 pb-12">
            <!-- ── HÉROE ── -->
            <header class="sub-hero">
                <div class="sub-hero-inner">
                    <div class="page-title-group">
                        <div class="icon-tile icon-tile-lg" aria-hidden="true">
                            <app-icon name="crown" [size]="26" />
                        </div>
                        <div>
                            <p class="sub-eyebrow">Mi negocio</p>
                            <h1 class="sub-title">Tu plan y suscripción</h1>
                            <p class="sub-sub">
                                Esto es lo que incluye cada nivel. El precio lo fija la plataforma —
                                nunca lo escribimos a mano.
                            </p>
                        </div>
                    </div>
                    <div class="sub-plan-chip">
                        <span class="sub-plan-chip-dot"></span>
                        <div>
                            <p class="sub-plan-chip-label">Plan efectivo</p>
                            <p class="sub-plan-chip-value">{{ bootstrap.effectivePlan() }}</p>
                        </div>
                    </div>
                </div>
            </header>

            <!-- ── ESTADO ── -->
            <section class="sub-status">
                @if (bootstrap.loading() && !bootstrap.loaded()) {
                    <div class="sub-status-loading">
                        <div class="shimmer-dot"></div>
                        <p>Cargando estado de tu suscripción...</p>
                    </div>
                } @else if (bootstrap.error(); as err) {
                    <div class="sub-status-error">
                        <span class="icon-tile icon-tile-sm icon-tile-rose" aria-hidden="true">
                            <app-icon name="alert-circle" [size]="18" />
                        </span>
                        <div>
                            <p class="font-bold text-pink-900">No pudimos cargar el estado</p>
                            <p class="text-sm opacity-80">{{ err }}</p>
                        </div>
                        <button class="sub-retry" (click)="bootstrap.refresh()">Reintentar</button>
                    </div>
                } @else {
                    <div class="sub-status-grid">
                        <div class="sub-tile">
                            <span class="icon-tile icon-tile-sm" aria-hidden="true">
                                <app-icon name="gem" [size]="19" />
                            </span>
                            <div>
                                <p class="sub-tile-label">Plan efectivo</p>
                                <p class="sub-tile-value" [style.color]="planColor()">{{ bootstrap.effectivePlan() }}</p>
                                <p class="sub-tile-hint">{{ planTagline() }}</p>
                            </div>
                        </div>

                        <div class="sub-tile">
                            <span class="icon-tile icon-tile-sm icon-tile-emerald" aria-hidden="true">
                                <app-icon name="shield-check" [size]="19" />
                            </span>
                            <div>
                                <p class="sub-tile-label">Estado</p>
                                <span class="status-pill" [ngClass]="statusPillClass()">{{ statusLabel() }}</span>
                                <p class="sub-tile-hint">{{ statusHint() }}</p>
                            </div>
                        </div>

                        <div class="sub-tile">
                            <span class="icon-tile icon-tile-sm icon-tile-violet" aria-hidden="true">
                                <app-icon name="calendar" [size]="19" />
                            </span>
                            <div>
                                <p class="sub-tile-label">Próximo evento</p>
                                @if (nextEventLabel(); as lbl) {
                                    <p class="sub-tile-value">{{ lbl }}</p>
                                    <p class="sub-tile-hint">{{ nextEventIso() | date: 'fullDate' }}</p>
                                } @else {
                                    <p class="sub-tile-value">—</p>
                                    <p class="sub-tile-hint">Sin renovaciones programadas.</p>
                                }
                            </div>
                        </div>

                        <div class="sub-tile">
                            <span class="icon-tile icon-tile-sm icon-tile-amber" aria-hidden="true">
                                <app-icon name="hourglass" [size]="19" />
                            </span>
                            <div>
                                <p class="sub-tile-label">Cambio programado</p>
                                @if (bootstrap.pendingPlanTier(); as pending) {
                                    <p class="sub-tile-value">
                                        Pasará a <span class="text-pink-600">{{ pending }}</span>
                                    </p>
                                    <p class="sub-tile-hint">
                                        el {{ bootstrap.pendingPlanEffectiveAt() | date: 'longDate' }}
                                    </p>
                                } @else {
                                    <p class="sub-tile-value">Sin cambios</p>
                                    <p class="sub-tile-hint">Tu plan se queda como está.</p>
                                }
                            </div>
                        </div>
                    </div>

                    @if (bootstrap.isLocked()) {
                        <div class="sub-alert sub-alert-locked">
                            <div class="icon-tile icon-tile-sm icon-tile-rose" aria-hidden="true">
                                <app-icon name="lock" [size]="18" />
                            </div>
                            <div class="sub-alert-body">
                                <p class="sub-alert-title">Tu cuenta está bloqueada.</p>
                                <p class="sub-alert-sub">Elige un plan y completa el pago para volver a entrar al panel.</p>
                            </div>
                            <a
                                [routerLink]="['/admin/subscription/checkout']"
                                [queryParams]="checkoutQueryParams()"
                                class="sub-alert-cta">
                                <app-icon name="credit-card" [size]="15" />
                                {{ bootstrap.hasRecoverablePreapproval() ? 'Actualizar tarjeta' : 'Ir a pagar' }}
                            </a>
                        </div>
                    } @else if (bootstrap.subscriptionStatus() === 'Trialing' && bootstrap.daysLeft() > 0) {
                        <div class="sub-alert sub-alert-trial">
                            <div class="icon-tile icon-tile-sm" aria-hidden="true">
                                <app-icon name="sparkles" [size]="18" />
                            </div>
                            <div class="sub-alert-body">
                                <p class="sub-alert-title">
                                    Estás en prueba — te quedan {{ bootstrap.daysLeft() }}
                                    {{ bootstrap.daysLeft() === 1 ? 'día' : 'días' }} Pro.
                                </p>
                                <p class="sub-alert-sub">
                                    Cuando termine la prueba, tu cuenta se bloquea hasta que elijas un plan.
                                </p>
                            </div>
                        </div>
                    } @else if (bootstrap.subscriptionStatus() === 'PastDue') {
                        <div class="sub-alert sub-alert-pastdue">
                            <div class="icon-tile icon-tile-sm icon-tile-amber" aria-hidden="true">
                                <app-icon name="alert-triangle" [size]="18" />
                            </div>
                            <div class="sub-alert-body">
                                @if (bootstrap.accessLevel() === 'Full' && bootstrap.hoursUntilNextRestriction() !== null) {
                                    <p class="sub-alert-title">
                                        Pago pendiente. Tienes {{ bootstrap.hoursUntilNextRestriction() }} horas con acceso completo.
                                    </p>
                                    <p class="sub-alert-sub">Después podrás consultar tus datos, pero no hacer cambios.</p>
                                } @else if (bootstrap.accessLevel() === 'ReadOnly' && bootstrap.hoursUntilNextRestriction() !== null) {
                                    <p class="sub-alert-title">
                                        Tu cuenta está en solo lectura. Se bloqueará totalmente en
                                        {{ bootstrap.hoursUntilNextRestriction() }} horas si no se confirma el pago.
                                    </p>
                                } @else {
                                    <p class="sub-alert-title">Tu cuenta está bloqueada por falta de pago.</p>
                                }
                            </div>
                            <a
                                [routerLink]="['/admin/subscription/checkout']"
                                [queryParams]="checkoutQueryParams()"
                                class="sub-alert-cta">
                                <app-icon name="credit-card" [size]="15" /> Actualizar tarjeta
                            </a>
                        </div>
                    }
                }
            </section>

            <!-- ── PLANES ── -->
            <section class="sub-plans">
                <div class="sub-plans-head">
                    <div>
                        <h2 class="sub-section-title">Elige tu plan</h2>
                        <p class="sub-section-sub">
                            Cambias o cancelas cuando quieras. El cargo es recurrente y seguro.
                        </p>
                    </div>

                    <div class="periodicity-toggle" role="group" aria-label="Periodicidad de pago">
                        @for (opt of periodicities; track opt.key) {
                            <button
                                type="button"
                                class="period-btn"
                                [attr.aria-pressed]="periodicity() === opt.key"
                                [class.period-active]="periodicity() === opt.key"
                                (click)="setPeriodicity(opt.key)">
                                <span class="period-label">{{ opt.label }}</span>
                                @if (opt.badge) {
                                    <span class="period-badge">{{ opt.badge }}</span>
                                }
                            </button>
                        }
                    </div>
                </div>

                @if (pricing(); as p) {
                    <div class="plans-grid">
                        @for (plan of p.plans; track plan.planTier) {
                            <article
                                class="plan-card"
                                [class.plan-basico]="plan.planTier === 'Básico'"
                                [class.plan-pro]="plan.planTier === 'Pro'"
                                [class.plan-elite]="plan.planTier === 'Elite'"
                                [class.plan-current]="isCurrentPlan(plan.planTier)"
                                [class.plan-recommended]="plan.planTier === recommendedPlan"
                                [class.plan-locked]="!canPick(plan.planTier)"
                                [style.--plan-accent]="theme(plan.planTier).accent"
                                [style.--plan-soft]="theme(plan.planTier).soft">
                                @if (plan.planTier === recommendedPlan) {
                                    <span class="plan-flag">Más popular</span>
                                }
                                @if (isCurrentPlan(plan.planTier) && !bootstrap.isLocked()) {
                                    <span class="plan-current-badge">
                                        <app-icon name="sparkles" [size]="11" /> Tu plan
                                    </span>
                                }

                                <header class="plan-head">
                                    <div class="plan-head-row">
                                        <span class="plan-icon" aria-hidden="true">
                                            <app-icon [name]="theme(plan.planTier).icon" [size]="24" />
                                        </span>
                                        <div>
                                            <h3 class="plan-name">{{ plan.planTier }}</h3>
                                            <p class="plan-tag">{{ planTagline(plan.planTier) }}</p>
                                        </div>
                                    </div>
                                </header>

                                <div class="plan-price">
                                    <span class="plan-amount">&#36;{{ priceFor(plan) | number: '1.2-2' }}</span>
                                    <span class="plan-cycle">
                                        /{{ cycleLabel() }}
                                        @if (periodicity() === 'quarterly' && plan.quarterlyDiscountPct > 0) {
                                            <span class="plan-save">−{{ plan.quarterlyDiscountPct }}%</span>
                                        }
                                        @if (periodicity() === 'annual' && plan.annualDiscountPct > 0) {
                                            <span class="plan-save">−{{ plan.annualDiscountPct }}%</span>
                                        }
                                    </span>
                                    <span class="plan-currency">MXN</span>
                                </div>

                                <ul class="plan-features">
                                    @for (f of featuresFor(plan.planTier); track f.key) {
                                        <li [class.feature-off]="!f.enabled">
                                            <span class="feature-mark" [class.feature-off-mark]="!f.enabled">
                                                @if (f.enabled) {
                                                    <app-icon name="check" [size]="11" [strokeWidth]="2.8" />
                                                } @else {
                                                    <app-icon name="minus" [size]="10" />
                                                }
                                            </span>
                                            <app-icon [name]="f.icon" [size]="15" class="feature-ico" />
                                            <span class="feature-label">{{ f.label }}</span>
                                            @if (!f.enabled) {
                                                <span class="feature-required">{{ f.requiredPlan }}</span>
                                            }
                                        </li>
                                    }
                                </ul>

                                <div class="plan-cta">
                                    @if (isCurrentPlan(plan.planTier) && !bootstrap.isLocked()) {
                                        <button class="plan-btn plan-btn-current" disabled>
                                            <app-icon name="check-circle" [size]="16" /> Tu plan actual
                                        </button>
                                    } @else if (isPendingPlan(plan.planTier)) {
                                        <button class="plan-btn plan-btn-pending" disabled>
                                            <app-icon name="hourglass" [size]="15" /> Cambio programado
                                        </button>
                                    } @else {
                                        <button
                                            class="plan-btn"
                                            [class.plan-btn-primary]="plan.planTier === recommendedPlan || shouldUpgrade(plan.planTier)"
                                            [disabled]="actionInFlight() === plan.planTier"
                                            (click)="onChoose(plan)">
                                            @if (actionInFlight() === plan.planTier) {
                                                Procesando...
                                            } @else if (shouldUpgrade(plan.planTier)) {
                                                Elegir {{ plan.planTier }}
                                            } @else if (isDowngrade(plan.planTier)) {
                                                Bajar a {{ plan.planTier }}
                                            } @else {
                                                Volver a {{ plan.planTier }}
                                            }
                                        </button>
                                    }
                                </div>
                            </article>
                        }
                    </div>
                } @else if (loadingPricing()) {
                    <div class="plans-grid">
                        @for (i of [1,2,3]; track i) {
                            <div class="shimmer h-96 rounded-3xl"></div>
                        }
                    </div>
                } @else if (pricingError(); as err) {
                    <div class="sub-pricing-error">
                        <div class="icon-tile icon-tile-rose mx-auto mb-2" aria-hidden="true">
                            <app-icon name="alert-circle" [size]="20" />
                        </div>
                        <p class="font-bold">No pudimos cargar los precios.</p>
                        <p class="opacity-70 text-sm mt-1">{{ err }}</p>
                        <button class="sub-retry mt-4" (click)="loadPricing()">Reintentar</button>
                    </div>
                }
            </section>

            <!-- ── ADMINISTRAR SUSCRIPCIÓN ── -->
            @if (hasActiveSubscription() && !bootstrap.isLocked()) {
                <section class="sub-manage">
                    <div class="sub-manage-head">
                        <div>
                            <p class="sub-eyebrow">Administrar</p>
                            <h2 class="sub-section-title">Tu suscripción</h2>
                            <p class="sub-section-sub">
                                Cambias de plan, periodicidad o cancelas. La cancelación deja tu cuenta
                                activa hasta el fin del periodo pagado.
                            </p>
                        </div>
                    </div>

                    <div class="sub-manage-grid">
                        <div class="sub-manage-tile">
                            <span class="icon-tile icon-tile-sm" aria-hidden="true">
                                <app-icon name="gem" [size]="18" />
                            </span>
                            <p class="sub-manage-label">Plan actual</p>
                            <p class="sub-manage-value">{{ bootstrap.planTier() }}</p>
                            <p class="sub-manage-sub">Suscripción recurrente con Mercado Pago.</p>
                        </div>
                        <div class="sub-manage-tile">
                            <span class="icon-tile icon-tile-sm icon-tile-violet" aria-hidden="true">
                                <app-icon name="calendar" [size]="18" />
                            </span>
                            <p class="sub-manage-label">Próximo cobro</p>
                            <p class="sub-manage-value">
                                @if (bootstrap.currentPeriodEndsAt()) {
                                    {{ bootstrap.currentPeriodEndsAt() | date: 'longDate' }}
                                } @else {
                                    —
                                }
                            </p>
                            <p class="sub-manage-sub">Cargos automáticos con la tarjeta que diste de alta.</p>
                        </div>
                        <div class="sub-manage-tile">
                            <span class="icon-tile icon-tile-sm icon-tile-emerald" aria-hidden="true">
                                <app-icon name="shield-check" [size]="18" />
                            </span>
                            <p class="sub-manage-label">Estado</p>
                            <p class="sub-manage-value">{{ statusLabel() }}</p>
                            <p class="sub-manage-sub">{{ statusHint() }}</p>
                        </div>
                    </div>

                    <div class="sub-manage-actions">
                        <button
                            type="button"
                            class="sub-manage-btn sub-manage-primary"
                            [disabled]="actionInFlight() === 'checkout'"
                            (click)="goToCheckoutWithCurrent()">
                            <app-icon name="credit-card" [size]="16" /> Cambiar tarjeta o plan
                        </button>
                        <button
                            type="button"
                            class="sub-manage-btn sub-manage-danger"
                            [disabled]="actionInFlight() === 'cancel'"
                            (click)="onCancel()">
                            @if (actionInFlight() === 'cancel') {
                                Cancelando...
                            } @else {
                                Cancelar suscripción
                            }
                        </button>
                    </div>

                    @if (bootstrap.pendingPlanTier()) {
                        <p class="sub-manage-pending">
                            <app-icon name="hourglass" [size]="15" />
                            <span>Cambio programado a <strong>{{ bootstrap.pendingPlanTier() }}</strong>
                            el {{ bootstrap.pendingPlanEffectiveAt() | date: 'longDate' }}.</span>
                        </p>
                    }
                </section>
            }

            <!-- ── FAQ ── -->
            <section class="sub-faq">
                <h3 class="sub-faq-title">Dudas frecuentes</h3>
                <details>
                    <summary>¿Cuándo me cobran?</summary>
                    <p>
                        Al elegir un plan se crea una suscripción recurrente. La primera fecha de cobro
                        se programa al final de tu prueba (si estás en trial) o al confirmar el pago.
                    </p>
                </details>
                <details>
                    <summary>¿Puedo cancelar?</summary>
                    <p>
                        Sí, en cualquier momento. Tu cuenta sigue activa hasta el final del periodo
                        pagado; después pasa a "Bloqueada" hasta que elijas otro plan.
                    </p>
                </details>
                <details>
                    <summary>¿Qué pasa cuando termina la prueba?</summary>
                    <p>
                        Tu cuenta se bloquea. Eliges un plan, pagas y vuelves a entrar — tus datos
                        (pedidos, clientas, rutas) están intactos.
                    </p>
                </details>
            </section>
        </div>
    `,
    styles: [`
:host{display:block;min-width:0;font-family:var(--font-body);--i:#831843;--m:#93627e;--p:#db2777;--b:#fbcfe8;--b2:#fce7f3;--s:#fdf2f8}
.sub-page{min-width:0;color:var(--nenis-ink)}
.sub-hero,.sub-manage{border:1px solid var(--nenis-border);box-shadow:var(--shadow-coquette);background:radial-gradient(120% 200% at 100% 0%,rgba(236,72,153,.13) 0%,transparent 55%),radial-gradient(120% 200% at 0% 100%,rgba(139,92,246,.1) 0%,transparent 55%),linear-gradient(135deg,rgba(255,255,255,.94),rgba(253,242,248,.92))}
.sub-hero{position:relative;border-radius:1.75rem;padding:1.6rem 1.9rem;overflow:hidden}
.sub-hero-inner{display:flex;align-items:center;justify-content:space-between;gap:1.5rem;flex-wrap:wrap}
.sub-eyebrow,.sub-tile-label,.sub-manage-label{font-weight:800;text-transform:uppercase;color:var(--p)}
.sub-eyebrow{font-size:.7rem;letter-spacing:.16em;margin:0 0 .25rem}
.sub-title{font-family:var(--font-headings);font-size:clamp(1.55rem,3.2vw,2.2rem);font-weight:800;color:var(--i);margin:0;line-height:1.15}
.sub-sub{color:var(--m);font-size:.88rem;font-weight:600;margin:.35rem 0 0;max-width:520px}
.sub-plan-chip{display:inline-flex;align-items:center;gap:.7rem;background:rgba(255,255,255,.9);border:1px solid var(--b);border-radius:1rem;padding:.7rem 1.1rem;box-shadow:0 8px 20px -10px rgba(236,72,153,.3)}
.sub-plan-chip-dot{width:11px;height:11px;border-radius:999px;background:linear-gradient(135deg,#ec4899,#be185d);box-shadow:0 0 0 4px rgba(236,72,153,.18)}
.sub-plan-chip-label{font-size:.62rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#be185d;margin:0}
.sub-plan-chip-value{font-family:var(--font-headings);font-size:1.25rem;color:var(--i);font-weight:900;margin:0;line-height:1.1}
.sub-status-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:1rem}
.sub-tile{display:flex;align-items:flex-start;gap:.85rem;padding:1.1rem 1.2rem;background:var(--nenis-surface);border:1px solid var(--nenis-border);border-radius:1.25rem;box-shadow:0 8px 22px -16px rgba(190,24,93,.22)}
.sub-tile-label,.sub-manage-label{font-size:.64rem;letter-spacing:.12em;margin:0 0 .2rem}
.sub-tile-value{font-family:var(--font-headings);font-size:1.2rem;font-weight:800;color:var(--i);margin:0;line-height:1.2}
.sub-tile-hint,.sub-manage-sub{color:var(--m);font-size:.78rem;font-weight:600;margin:.18rem 0 0}
.sub-status-loading,.sub-status-error{display:flex;align-items:center;gap:.85rem;border-radius:1.2rem;padding:1.15rem 1.35rem}
.sub-status-loading{color:#9d174d;background:rgba(255,255,255,.85)}
.sub-status-error{color:#9f1239;background:#fff1f2;border:1px solid #fecdd3}
.sub-retry{background:linear-gradient(135deg,#f472b6,#ec4899,var(--p));color:#fff;border:0;padding:.52rem 1.15rem;border-radius:999px;font-weight:800;font-size:.8rem;margin-left:auto;cursor:pointer}
.shimmer-dot{width:1rem;height:1rem;border-radius:999px;background:linear-gradient(90deg,var(--b),#f9a8d4,var(--b));background-size:200% 100%;animation:shimmer 1.4s linear infinite}
.status-pill{display:inline-flex;align-items:center;gap:.35rem;padding:.26rem .72rem;border-radius:999px;font-weight:800;font-size:.72rem;text-transform:uppercase;letter-spacing:.06em;margin:.15rem 0}
.pill-active{background:#dcfce7;color:#15803d}
.pill-trialing{background:var(--b2);color:#be185d}
.pill-pastdue{background:#fef3c7;color:#b45309}
.pill-expired,.pill-canceled{background:#fee2e2;color:#b91c1c}
.sub-alert{display:flex;align-items:center;gap:1rem;margin-top:1rem;padding:1rem 1.25rem;border-radius:1.25rem;border:1px solid var(--nenis-border)}
.sub-alert-locked{background:#fff1f2;border-color:#fecdd3}
.sub-alert-trial{background:var(--s)}
.sub-alert-pastdue{background:#fffbeb;border-color:#fde68a}
.sub-alert-title{font-weight:800;color:var(--i);margin:0}
.sub-alert-sub{color:var(--m);font-size:.84rem;font-weight:600;margin:.15rem 0 0}
.sub-alert-cta{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;flex-shrink:0;margin-left:auto;background:linear-gradient(135deg,#ec4899,#be185d);color:#fff;padding:.62rem 1.2rem;border-radius:999px;text-decoration:none;font-weight:800;font-size:.84rem;box-shadow:0 8px 18px rgba(190,24,93,.28)}
.sub-plans-head{display:flex;align-items:flex-end;justify-content:space-between;gap:1.25rem;flex-wrap:wrap;margin-bottom:1.35rem}
.sub-section-title{font-family:var(--font-headings);font-size:1.55rem;font-weight:800;color:var(--i);margin:0}
.sub-section-sub{color:var(--m);font-size:.88rem;font-weight:600;margin:.15rem 0 0}
.periodicity-toggle{display:inline-flex;padding:.3rem;background:rgba(255,255,255,.92);border-radius:999px;border:1px solid var(--b);box-shadow:0 6px 18px rgba(244,114,182,.12);gap:.25rem}
.period-btn{border:0;background:transparent;color:#9d174d;padding:.5rem 1rem;border-radius:999px;font:700 .82rem var(--font-body);display:inline-flex;align-items:center;gap:.4rem;cursor:pointer;transition:all .2s ease}
.period-active{background:linear-gradient(135deg,#ec4899,#be185d);color:#fff;box-shadow:0 6px 16px rgba(190,24,93,.28)}
.period-badge{font-size:.62rem;padding:.1rem .45rem;background:var(--b2);color:#be185d;border-radius:999px;font-weight:800}
.period-active .period-badge{background:rgba(255,255,255,.25);color:#fff}
.plans-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:1.25rem;align-items:stretch}
.plan-card{position:relative;display:flex;flex-direction:column;gap:.9rem;padding:1.55rem 1.45rem;border-radius:1.6rem;border:1.5px solid var(--b2);background:var(--nenis-surface);box-shadow:var(--shadow-coquette);transition:transform .22s ease,box-shadow .22s ease}
.plan-card:hover{transform:translateY(-4px);box-shadow:0 22px 44px -20px rgba(190,24,93,.32)}
.plan-basico{border-color:color-mix(in srgb,var(--plan-accent) 28%,var(--b2))}
.plan-basico .plan-head h3,.plan-basico .plan-amount{color:var(--plan-accent)}
.plan-pro.plan-recommended{border:2px solid #ec4899;background:radial-gradient(140% 120% at 50% 0%,rgba(236,72,153,.11) 0%,transparent 55%),rgba(255,255,255,.97);box-shadow:0 0 0 5px rgba(236,72,153,.1),0 24px 48px -20px rgba(190,24,93,.42);transform:translateY(-5px)}
.plan-pro .plan-amount{color:var(--p)}
.plan-elite{border:1.5px solid #4c1d95;color:#f3e8ff;background:radial-gradient(140% 130% at 100% 0%,rgba(251,191,36,.16) 0%,transparent 45%),linear-gradient(160deg,#3b0764 0%,#4c1d95 55%,#6d28d9 100%);box-shadow:0 18px 44px -20px rgba(76,29,149,.55)}
.plan-elite .plan-name,.plan-elite .plan-amount{color:#fde68a}
.plan-elite .plan-tag,.plan-elite .plan-cycle,.plan-elite .plan-currency{color:#ddd6fe}
.plan-elite .feature-label,.plan-elite .feature-ico{color:#ede9fe}
.plan-elite .feature-required{background:rgba(251,191,36,.18);color:#fde68a}
.plan-elite .plan-icon{background:rgba(253,230,138,.15);border-color:rgba(253,230,138,.35);color:#fde68a}
.plan-elite .plan-price{border-color:rgba(253,230,138,.25)}
.plan-elite .feature-mark{background:rgba(253,230,138,.16);color:#fde68a}
.plan-current{border-color:#16a34a;box-shadow:0 0 0 4px rgba(22,163,74,.12),0 20px 40px -18px rgba(22,163,74,.3)}
.plan-locked{opacity:.58}
.plan-flag,.plan-current-badge{position:absolute;top:-13px;font-size:.64rem;font-weight:800;text-transform:uppercase;border-radius:999px;white-space:nowrap}
.plan-flag{left:50%;transform:translateX(-50%);background:linear-gradient(135deg,#ec4899,#be185d);color:#fff;letter-spacing:.12em;padding:.3rem .9rem;box-shadow:0 8px 18px -6px rgba(190,24,93,.48)}
.plan-current-badge{display:inline-flex;align-items:center;gap:.3rem;right:1rem;background:#dcfce7;color:#15803d;letter-spacing:.1em;padding:.3rem .78rem}
.plan-head-row{display:flex;align-items:center;gap:.8rem}
.plan-icon{flex-shrink:0;width:48px;height:48px;border-radius:1.05rem;display:flex;align-items:center;justify-content:center;background:var(--plan-soft,var(--s));color:var(--plan-accent,var(--p));border:1px solid color-mix(in srgb,var(--plan-accent) 28%,#fff)}
.plan-name{font-family:var(--font-headings);font-size:1.45rem;color:var(--i);font-weight:900;margin:0}
.plan-tag{color:var(--m);font-size:.82rem;font-weight:600;margin:.1rem 0 0;line-height:1.4}
.plan-price{display:flex;align-items:baseline;gap:.4rem;flex-wrap:wrap;padding:.8rem 0;border-top:1px dashed var(--b);border-bottom:1px dashed var(--b)}
.plan-amount{font-family:var(--font-headings);font-size:2.45rem;font-weight:900;color:var(--plan-accent,var(--i));line-height:1}
.plan-currency{font-weight:700;font-size:.72rem;color:#9d174d}
.plan-cycle{font-weight:600;font-size:.85rem;color:#9d174d}
.plan-save{background:#dcfce7;color:#15803d;font-size:.68rem;font-weight:800;padding:.1rem .45rem;border-radius:999px;margin-left:.3rem}
.plan-features{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:.48rem}
.plan-features li{display:flex;align-items:center;gap:.5rem;font-size:.84rem;font-weight:600;color:var(--nenis-ink);line-height:1.35}
.feature-mark{flex-shrink:0;width:18px;height:18px;border-radius:999px;background:var(--plan-soft,var(--s));color:var(--plan-accent,#be185d);display:inline-flex;align-items:center;justify-content:center}
.feature-ico{color:var(--plan-accent,var(--p));opacity:.88}
.feature-off{opacity:.45}
.feature-off .feature-mark{background:#f3f4f6;color:#9ca3af}
.feature-off .feature-label{text-decoration:line-through}
.feature-required{margin-left:auto;flex-shrink:0;font-size:.62rem;color:#be123c;background:#ffe4e6;padding:.1rem .45rem;border-radius:999px;font-weight:800;text-transform:uppercase;letter-spacing:.05em}
.plan-cta{margin-top:auto;padding-top:.4rem}
.plan-btn,.sub-manage-btn{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;border-radius:999px;font:800 .88rem var(--font-body);cursor:pointer;background:#fff;transition:all .2s ease}
.plan-btn{width:100%;padding:.82rem 1rem;border:1.5px solid #f9a8d4;color:var(--i)}
.plan-btn:hover{background:var(--s);transform:translateY(-1px)}
.plan-btn-primary{background:linear-gradient(135deg,#f472b6,#ec4899,var(--p));color:#fff;border:0;box-shadow:0 10px 22px -10px rgba(190,24,93,.5)}
.plan-btn-primary:hover{background:linear-gradient(135deg,#ec4899,var(--p),#be185d)}
.plan-elite .plan-btn-primary{background:linear-gradient(135deg,#f59e0b,#b45309);color:#fff;border:0;box-shadow:0 10px 22px -10px rgba(180,83,9,.5)}
.plan-btn-current{background:#dcfce7;color:#15803d;border-color:#86efac;cursor:default}
.plan-btn-pending{background:var(--b2);color:#be185d;border-color:#f9a8d4;cursor:default}
.plan-btn:disabled{cursor:not-allowed;opacity:.88}
.sub-pricing-error,.sub-faq{background:var(--nenis-surface);border:1px solid var(--nenis-border);box-shadow:var(--shadow-coquette)}
.sub-pricing-error{border-radius:1.25rem;padding:1.5rem;text-align:center;color:#9d174d}
.sub-manage{border-radius:1.6rem;padding:1.55rem 1.75rem}
.sub-manage-head{margin-bottom:1rem}
.sub-manage-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1rem;margin:1rem 0}
.sub-manage-tile{padding:1rem 1.1rem;background:rgba(255,255,255,.88);border:1px solid var(--b2);border-radius:1.15rem}
.sub-manage-label{margin-top:.55rem}
.sub-manage-value{font-family:var(--font-headings);color:var(--i);font-size:1.12rem;font-weight:800;margin:0}
.sub-manage-actions{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:.4rem}
.sub-manage-btn{flex:1 1 200px;padding:.72rem 1.1rem;font-size:.86rem;border:1.5px solid}
.sub-manage-btn:hover{transform:translateY(-1px)}
.sub-manage-btn:disabled{opacity:.5;cursor:not-allowed}
.sub-manage-primary{background:linear-gradient(135deg,#ec4899,#be185d);color:#fff;border:0;box-shadow:0 10px 22px -10px rgba(190,24,93,.48)}
.sub-manage-danger{color:#be123c;border-color:#fecdd3;background:#fff7f8}
.sub-manage-danger:hover{background:#ffe4e6}
.sub-manage-pending{display:flex;align-items:center;gap:.5rem;margin-top:.75rem;padding:.65rem .9rem;background:#f0f9ff;border:1px solid #bae6fd;border-radius:.85rem;color:#0369a1;font-size:.84rem;font-weight:600}
.sub-faq{border-radius:1.5rem;padding:1.4rem 1.6rem}
.sub-faq-title{font-family:var(--font-headings);font-size:1.2rem;font-weight:800;color:var(--i);margin:0 0 .4rem}
.sub-faq details{border-bottom:1px solid var(--b2);padding:.7rem 0}
.sub-faq details:last-child{border-bottom:0}
.sub-faq summary{cursor:pointer;font-weight:700;color:var(--i);padding:.3rem 0}
.sub-faq p{margin:.4rem 0 0;color:var(--m);font-size:.86rem;font-weight:600}
@media (max-width:1000px){.plans-grid{grid-template-columns:1fr}.plan-pro.plan-recommended{transform:none}}
@media (max-width:640px){.sub-hero{padding:1.2rem}.sub-hero-inner{align-items:flex-start;gap:1rem}.sub-title{font-size:1.55rem;overflow-wrap:anywhere}.sub-sub{font-size:.84rem}.sub-plan-chip{max-width:100%}.sub-status-grid{grid-template-columns:minmax(0,1fr)}.sub-tile{min-width:0;padding:.9rem}.sub-tile>div{min-width:0}.sub-status-error{align-items:flex-start;flex-wrap:wrap;padding:.9rem}.sub-status-error>div{flex:1 1 calc(100% - 3rem);min-width:0;overflow-wrap:anywhere}.sub-retry{width:100%;min-height:44px;margin-left:0}.sub-alert{flex-wrap:wrap}.sub-alert-cta{width:100%;margin-left:0}.sub-plans-head{align-items:stretch;flex-direction:column;gap:.8rem}.sub-section-title{font-size:1.4rem}.periodicity-toggle{display:grid;width:100%;grid-template-columns:repeat(3,minmax(0,1fr));border-radius:1rem}.period-btn{min-width:0;flex-direction:column;justify-content:center;gap:.15rem;padding:.5rem .2rem;border-radius:.75rem;font-size:.72rem;line-height:1.2;text-align:center;white-space:normal}.period-label,.period-badge{min-width:0;overflow-wrap:anywhere}.period-badge{padding:.1rem .25rem;font-size:.56rem;white-space:normal}.plan-card{min-width:0;padding:1.25rem 1rem}.plan-tag{overflow-wrap:anywhere}.plan-amount{font-size:2.15rem}.plan-flag{max-width:calc(100% - 1rem)}.sub-manage-actions{flex-direction:column}.sub-manage-btn{min-height:44px;flex-basis:auto}.sub-faq{padding:1.1rem}.sub-faq p{line-height:1.5;overflow-wrap:anywhere}}
    `],
})
export class SubscriptionComponent implements OnInit {
    protected bootstrap = inject(BusinessBootstrapService);
    private subs = inject(SubscriptionService);
    private toast = inject(ToastService);
    private router = inject(Router);

    protected readonly periodicities = PERIODICITIES;
    protected readonly recommendedPlan: PlanTierName = 'Pro';

    protected periodicity = signal<PeriodicityKey>('monthly');
    protected pricing = signal<SubscriptionPricingDto | null>(null);
    protected loadingPricing = signal(true);
    protected pricingError = signal<string | null>(null);
    protected actionInFlight = signal<PlanTierName | 'cancel' | 'checkout' | null>(null);

    protected readonly PLAN_RANK: Record<string, number> = {
        'Básico': 1,
        Pro: 2,
        Elite: 3,
    };

    ngOnInit(): void {
        this.bootstrap.load();
        this.loadPricing();
    }

    protected theme(plan: PlanTierName): PlanTheme {
        return PLAN_THEMES[plan] ?? {
            icon: 'sparkles',
            accent: '#831843',
            soft: '#fdf2f8',
            tagline: '',
        };
    }

    protected setPeriodicity(key: PeriodicityKey): void {
        this.periodicity.set(key);
    }

    protected cycleLabel(): string {
        switch (this.periodicity()) {
            case 'quarterly': return '3 meses';
            case 'annual': return '12 meses';
            default: return 'mes';
        }
    }

    protected loadPricing(): void {
        this.loadingPricing.set(true);
        this.pricingError.set(null);
        this.subs.getPricing().subscribe({
            next: pricing => {
                this.pricing.set(pricing);
                this.loadingPricing.set(false);
            },
            error: err => {
                this.loadingPricing.set(false);
                this.pricingError.set(
                    err?.error?.message || 'Error desconocido al cargar precios.',
                );
            },
        });
    }

    protected isCurrentPlan(plan: PlanTierName): boolean {
        const status = this.bootstrap.subscriptionStatus();
        if (status !== 'Active' && status !== 'Trialing' && status !== 'PastDue') return false;
        return this.bootstrap.effectivePlan() === plan;
    }

    protected isPendingPlan(plan: PlanTierName): boolean {
        return this.bootstrap.pendingPlanTier() === plan;
    }

    protected canPick(plan: PlanTierName): boolean {
        if (this.isPendingPlan(plan)) return false;
        if (this.isCurrentPlan(plan)) return false;
        if (this.bootstrap.subscriptionStatus() === 'Canceled' && !this.bootstrap.isLocked()) return false;
        return plan !== 'Bloqueado';
    }

    protected shouldUpgrade(plan: PlanTierName): boolean {
        const current = this.bootstrap.planTier();
        return (this.PLAN_RANK[plan] ?? 0) > (this.PLAN_RANK[current] ?? 0);
    }

    protected isDowngrade(plan: PlanTierName): boolean {
        const current = this.bootstrap.planTier();
        return (this.PLAN_RANK[plan] ?? 0) < (this.PLAN_RANK[current] ?? 0);
    }

    protected priceFor(plan: SubscriptionPlanPriceDto): number {
        switch (this.periodicity()) {
            case 'quarterly': return plan.quarterlyPrice;
            case 'annual': return plan.annualPrice;
            default: return plan.monthlyPrice;
        }
    }

    protected planTagline(plan?: PlanTierName): string {
        const target = plan ?? this.bootstrap.effectivePlan();
        return PLAN_THEMES[target]?.tagline ?? (target === 'Bloqueado'
            ? 'Cuenta bloqueada por falta de pago.'
            : '');
    }

    protected planColor(): string {
        const plan = this.bootstrap.effectivePlan();
        if (plan === 'Pro') return '#db2777';
        if (plan === 'Elite') return '#b45309';
        if (plan === 'Básico') return '#7c3aed';
        if (plan === 'Bloqueado') return '#dc2626';
        return '#831843';
    }

    protected statusLabel(): string {
        const status = this.bootstrap.subscriptionStatus();
        switch (status) {
            case 'Active': return 'Activa';
            case 'Trialing': return 'En prueba';
            case 'PastDue': return 'Pago pendiente';
            case 'Expired': return 'Vencida';
            case 'Canceled': return 'Cancelada';
            default: return status;
        }
    }

    protected statusPillClass(): string {
        const status = this.bootstrap.subscriptionStatus();
        return `pill-${status.toLowerCase()}`;
    }

    protected statusHint(): string {
        const status = this.bootstrap.subscriptionStatus();
        const days = this.bootstrap.daysLeft();
        if (status === 'Trialing' && days > 0) {
            return `Tu prueba Pro termina en ${days} ${days === 1 ? 'día' : 'días'}.`;
        }
        if (status === 'Active') return 'Tu suscripción está al día.';
        if (status === 'PastDue' && this.bootstrap.accessLevel() === 'ReadOnly') {
            return 'Tu tienda está en solo lectura. Actualiza la tarjeta para restablecer los cambios.';
        }
        if (status === 'PastDue') return 'Actualiza la tarjeta para mantener el acceso completo.';
        if (status === 'Expired') return 'Elige un plan para reactivar la cuenta.';
        if (status === 'Canceled') return 'Tu cuenta está activa hasta fin de periodo.';
        return '';
    }

    protected nextEventLabel(): string | null {
        const status = this.bootstrap.subscriptionStatus();
        if (status === 'Trialing') return `Prueba termina en ${this.bootstrap.daysLeft()} días`;
        if (status === 'Active' && this.bootstrap.currentPeriodEndsAt()) {
            return 'Renueva el';
        }
        if (status === 'PastDue' && this.bootstrap.nextRestrictionAt()) {
            return this.bootstrap.accessLevel() === 'ReadOnly' ? 'Bloqueo total el' : 'Solo lectura desde';
        }
        if (status === 'Canceled' && this.bootstrap.currentPeriodEndsAt()) {
            return 'Se bloquea el';
        }
        return null;
    }

    protected nextEventIso(): string | null {
        const status = this.bootstrap.subscriptionStatus();
        if (status === 'Trialing' && this.bootstrap.trialEndsAt()) {
            return this.bootstrap.trialEndsAt();
        }
        if (status === 'PastDue' && this.bootstrap.nextRestrictionAt()) {
            return this.bootstrap.nextRestrictionAt();
        }
        if (this.bootstrap.currentPeriodEndsAt()) {
            return this.bootstrap.currentPeriodEndsAt();
        }
        return null;
    }

    protected featuresFor(plan: PlanTierName) {
        const rank = this.PLAN_RANK[plan] ?? 0;
        return this.bootstrap.featureCatalog().map(f => ({
            ...f,
            enabled: (this.PLAN_RANK[f.requiredPlan] ?? 0) <= rank,
        }));
    }

    protected hasActiveSubscription(): boolean {
        const status = this.bootstrap.subscriptionStatus();
        return status === 'Active' ||
            status === 'Trialing' && this.bootstrap.hasRecoverablePreapproval();
    }

    protected checkoutQueryParams(): Record<string, string> {
        const currentPlan = this.bootstrap.planTier();
        const plan = currentPlan === 'Bloqueado' ? this.recommendedPlan : currentPlan;
        const queryParams: Record<string, string> = {
            plan,
            periodicity: this.bootstrap.subscriptionPeriodicity(),
        };

        if (this.bootstrap.hasRecoverablePreapproval()) {
            queryParams['mode'] = 'recover';
        }

        return queryParams;
    }

    protected onChoose(plan: SubscriptionPlanPriceDto): void {
        if (this.actionInFlight()) return;
        const status = this.bootstrap.subscriptionStatus();
        if (status === 'PastDue' || status === 'Expired' || this.bootstrap.isLocked()) {
            this.router.navigate(['/admin/subscription/checkout'], {
                queryParams: {
                    plan: plan.planTier,
                    periodicity: this.periodicity(),
                    ...(this.bootstrap.hasRecoverablePreapproval() ? { mode: 'recover' } : {}),
                },
            });
            return;
        }

        // Si hay suscripcion activa (preapproval vivo) y solo queremos ajustar
        // plan/periodicidad, NO pedimos nueva tarjeta: usamos updatePreapproval.
        // Si la cuenta esta bloqueada o sin preapproval, vamos al checkout.
        if (this.hasActiveSubscription() && !this.bootstrap.isLocked()) {
            this.actionInFlight.set(plan.planTier);
            this.adjustPreapproval(plan.planTier);
            return;
        }
        this.router.navigate(['/admin/subscription/checkout'], {
            queryParams: { plan: plan.planTier, periodicity: this.periodicity() },
        });
    }

    protected goToCheckoutWithCurrent(): void {
        this.router.navigate(['/admin/subscription/checkout'], {
            queryParams: this.checkoutQueryParams(),
        });
    }

    protected onCancel(): void {
        if (this.actionInFlight()) return;
        const ok = window.confirm(
            '¿Cancelar la suscripción? Tu cuenta sigue activa hasta el fin del periodo pagado; después pasa a Bloqueada.',
        );
        if (!ok) return;

        this.actionInFlight.set('cancel');
        this.subs.cancelPreapproval().subscribe({
            next: () => {
                this.toast.success('Suscripción cancelada. Tu cuenta sigue activa hasta el fin del periodo.');
                this.actionInFlight.set(null);
                this.bootstrap.refresh();
            },
            error: err => {
                this.toast.error(
                    err?.error?.message || 'No pudimos cancelar la suscripción. Intenta de nuevo.',
                );
                this.actionInFlight.set(null);
            },
        });
    }

    private adjustPreapproval(plan: PlanTierName): void {
        this.subs
            .updatePreapproval({
                planTier: plan,
                periodicity: this.periodicity() as PeriodicityName,
            })
            .subscribe({
                next: summary => {
                    if (this.shouldUpgrade(plan)) {
                        this.toast.success(
                            `Listo. Tu plan ahora es ${summary.planTier}. El próximo cargo ya refleja el nuevo monto.`,
                        );
                    } else {
                        this.toast.success(
                            `Tu plan cambiará a ${summary.planTier} al final del periodo.`,
                        );
                    }
                    this.actionInFlight.set(null);
                    this.bootstrap.refresh();
                },
                error: err => {
                    this.toast.error(
                        err?.error?.message || 'No pudimos ajustar la suscripción. Intenta de nuevo.',
                    );
                    this.actionInFlight.set(null);
                },
            });
    }
}
