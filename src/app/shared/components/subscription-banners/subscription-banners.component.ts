import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { BusinessBootstrapService } from '../../../core/services/business-bootstrap.service';
import { AppIconComponent } from '../app-icon/app-icon.component';

@Component({
    selector: 'app-subscription-banners',
    standalone: true,
    imports: [DatePipe, RouterLink, AppIconComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="banners-stack">
            @if (showTrial()) {
                <div class="banner banner-trial" role="status">
                    <span class="banner-icon banner-icon-trial">
                        <app-icon name="sparkles" [size]="18" />
                    </span>
                    <div class="banner-text">
                        <p class="banner-title">
                            Estás en prueba Pro
                            <span class="banner-meta">
                                · {{ bootstrap.daysLeft() }}
                                {{ bootstrap.daysLeft() === 1 ? 'día restante' : 'días restantes' }}
                            </span>
                        </p>
                        <p class="banner-sub">
                            Cuando termine, tu cuenta se bloquea hasta que elijas un plan.
                        </p>
                    </div>
                    <a routerLink="/admin/subscription" class="banner-cta">Ver planes</a>
                </div>
            }

            @if (showPastDue()) {
                <div class="banner banner-pastdue" role="alert">
                    <span class="banner-icon banner-icon-pastdue">
                        <app-icon name="alert-triangle" [size]="18" />
                    </span>
                    <div class="banner-text">
                        <p class="banner-title">
                            Pago pendiente
                            <span class="banner-meta">
                                @if (bootstrap.accessLevel() === 'Full' && bootstrap.hoursUntilNextRestriction() !== null) {
                                    · {{ bootstrap.hoursUntilNextRestriction() }} h con acceso completo
                                } @else if (bootstrap.accessLevel() === 'ReadOnly' && bootstrap.hoursUntilNextRestriction() !== null) {
                                    · {{ bootstrap.hoursUntilNextRestriction() }} h antes del bloqueo total
                                } @else {
                                    · acceso bloqueado
                                }
                            </span>
                        </p>
                        @if (bootstrap.accessLevel() === 'Full' && bootstrap.hoursUntilNextRestriction() !== null) {
                            <p class="banner-sub">Después tendrás acceso de solo lectura. Actualiza tu tarjeta para evitarlo.</p>
                        } @else if (bootstrap.accessLevel() === 'ReadOnly') {
                            <p class="banner-sub">Tu tienda está en solo lectura. Actualiza tu tarjeta para reactivar los cambios.</p>
                        } @else {
                            <p class="banner-sub">Tu cuenta está bloqueada. Actualiza tu tarjeta para reactivar el acceso.</p>
                        }
                    </div>
                    <a
                        routerLink="/admin/subscription/checkout"
                        [queryParams]="{
                            plan: bootstrap.planTier(),
                            periodicity: bootstrap.subscriptionPeriodicity(),
                            mode: 'recover'
                        }"
                        class="banner-cta">Actualizar tarjeta</a>
                </div>
            }

            @if (showPendingPlan()) {
                <div class="banner banner-pending" role="status">
                    <span class="banner-icon banner-icon-pending">
                        <app-icon name="clock" [size]="18" />
                    </span>
                    <div class="banner-text">
                        <p class="banner-title">
                            Cambio de plan programado
                        </p>
                        <p class="banner-sub">
                            El {{ bootstrap.pendingPlanEffectiveAt() | date: 'longDate' }}
                            pasarás a <strong>{{ bootstrap.pendingPlanTier() }}</strong>.
                        </p>
                    </div>
                    <a routerLink="/admin/subscription" class="banner-cta">Revisar</a>
                </div>
            }
        </div>
    `,
    styles: [`
        :host { display: block; }
        .banners-stack {
            display: flex;
            flex-direction: column;
            gap: 0.75rem;
            padding: 0 0 1rem;
        }
        .banner {
            display: flex;
            align-items: center;
            gap: 0.9rem;
            padding: 0.85rem 1.15rem;
            border-radius: 1.25rem;
            border: 1px solid rgba(244, 114, 182, 0.22);
            background: white;
            box-shadow: 0 8px 24px -12px rgba(244, 114, 182, 0.3);
        }
        .banner-icon {
            width: 38px;
            height: 38px;
            flex: 0 0 auto;
            border-radius: 12px;
            display: grid;
            place-items: center;
        }
        .banner-icon-trial { background: rgba(236, 72, 153, 0.14); color: #be185d; }
        .banner-icon-pastdue { background: rgba(245, 158, 11, 0.18); color: #b45309; }
        .banner-icon-pending { background: rgba(59, 130, 246, 0.16); color: #1d4ed8; }
        .banner-text { flex: 1; }
        .banner-title {
            font-weight: 800;
            color: #831843;
            margin: 0;
            line-height: 1.2;
        }
        .banner-meta {
            color: #be185d;
            font-weight: 700;
            font-size: 0.85rem;
        }
        .banner-sub {
            color: #9d174d;
            font-size: 0.85rem;
            margin: 0.15rem 0 0;
        }
        .banner-cta {
            flex-shrink: 0;
            text-decoration: none;
            background: linear-gradient(135deg, #ec4899, #be185d);
            color: white;
            padding: 0.5rem 1rem;
            border-radius: 999px;
            font-weight: 700;
            font-size: 0.8rem;
            box-shadow: 0 6px 14px rgba(190, 24, 93, 0.3);
            transition: transform 0.2s ease;
        }
        .banner-cta:hover { transform: translateY(-1px); }

        .banner-trial { background: linear-gradient(135deg, #fdf2f8, #fce7f3); }
        .banner-pastdue {
            background: linear-gradient(135deg, #fffbeb, #fef3c7);
            border-color: rgba(245, 158, 11, 0.3);
        }
        .banner-pastdue .banner-cta {
            background: linear-gradient(135deg, #f59e0b, #b45309);
            box-shadow: 0 6px 14px rgba(180, 83, 9, 0.3);
        }
        .banner-pending {
            background: linear-gradient(135deg, #eff6ff, #dbeafe);
            border-color: rgba(59, 130, 246, 0.3);
        }
        .banner-pending .banner-title { color: #1e3a8a; }
        .banner-pending .banner-sub { color: #1e40af; }
        .banner-pending .banner-cta {
            background: linear-gradient(135deg, #3b82f6, #1d4ed8);
            box-shadow: 0 6px 14px rgba(29, 78, 216, 0.3);
        }

        @media (max-width: 640px) {
            .banners-stack { padding-bottom: 0.6rem; }
            .banner {
                flex-wrap: nowrap;
                gap: 0.65rem;
                padding: 0.7rem 0.8rem;
            }
            .banner-icon { width: 34px; height: 34px; }
            .banner-text { min-width: 0; }
            .banner-title { font-size: 0.82rem; }
            .banner-meta { font-size: 0.73rem; }
            .banner-sub {
                display: -webkit-box;
                overflow: hidden;
                -webkit-box-orient: vertical;
                -webkit-line-clamp: 2;
                line-clamp: 2;
                font-size: 0.74rem;
                line-height: 1.3;
            }
            .banner-cta {
                display: inline-flex;
                min-height: 44px;
                width: auto;
                flex: 0 0 auto;
                align-items: center;
                justify-content: center;
                padding: 0 0.8rem;
                font-size: 0.72rem;
                text-align: center;
                white-space: normal;
            }
        }
    `],
})
export class SubscriptionBannersComponent {
    protected bootstrap = inject(BusinessBootstrapService);

    protected showTrial = computed(() => {
        const status = this.bootstrap.subscriptionStatus();
        return status === 'Trialing' && this.bootstrap.daysLeft() > 0;
    });

    protected showPastDue = computed(() => {
        return this.bootstrap.subscriptionStatus() === 'PastDue';
    });

    protected showPendingPlan = computed(() => {
        return (
            !!this.bootstrap.pendingPlanTier() &&
            !!this.bootstrap.pendingPlanEffectiveAt() &&
            !this.bootstrap.isLocked()
        );
    });
}
