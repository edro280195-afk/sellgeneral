import { CommonModule } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { ToastService } from '../../../core/services/toast.service';
import { AuthService } from '../../../core/services/auth.service';
import { BuyerNotificationDto } from '../../../core/models';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../../shared/components/app-icon/app-icon.registry';

@Component({
    selector: 'app-notifications',
    standalone: true,
    imports: [CommonModule, RouterLink, AppIconComponent],
    template: `
        <div class="notifications-page page-shell">
            <header class="page-header">
                <div class="page-title-group">
                    <div class="icon-tile">
                        <app-icon name="bell" [size]="22" />
                    </div>
                    <div class="min-w-0">
                        <p class="page-eyebrow">Centro de actividad</p>
                        <h1 class="page-title">Notificaciones</h1>
                        <p class="page-subtitle">Alertas importantes de tu tienda, pedidos y operación diaria.</p>
                    </div>
                </div>
                <button class="btn-coquette btn-outline-pink secondary-button" type="button" [disabled]="!unreadCount()" (click)="markAllRead()">
                    <app-icon name="check-circle" [size]="15" />
                    <span>Marcar todo como leído</span>
                </button>
            </header>

            <section class="summary card-coquette" aria-label="Resumen de notificaciones">
                <div class="icon-tile">
                    <app-icon name="bell" [size]="20" />
                </div>
                <div class="summary-count"><strong>{{ unreadCount() }}</strong><span>sin leer</span></div>
                <p>Las notificaciones se sincronizan con tu cuenta para que no pierdas ningún pendiente.</p>
            </section>

            @if (loading()) {
                <div class="loading card-coquette" role="status">Cargando actividad…</div>
            } @else if (notifications().length) {
                <section class="notification-list" aria-label="Notificaciones">
                    @for (notification of notifications(); track notification.id) {
                        <article class="notification card-coquette" [class.unread]="!notification.readAt">
                            <div class="icon-tile icon-tile-sm" [class]="tileClassFor(notification.tag)">
                                <app-icon [name]="iconFor(notification.tag)" [size]="18" />
                            </div>
                            <div class="notification-copy">
                                <div class="notification-top">
                                    <h2>{{ notification.title }}</h2>
                                    <time>{{ notification.createdAt | date:'d MMM, h:mm a' }}</time>
                                </div>
                                <p>{{ notification.message }}</p>
                                <div class="notification-actions">
                                    @if (notification.orderId) {
                                        <a routerLink="/admin/orders" class="notification-link">
                                            <span>Ver pedido #{{ notification.orderId }}</span>
                                            <app-icon name="arrow-right" [size]="14" />
                                        </a>
                                    }
                                    @if (!notification.readAt) {
                                        <button class="mark-read-button" type="button" (click)="markRead(notification)">
                                            <app-icon name="check" [size]="14" />
                                            <span>Marcar como leída</span>
                                        </button>
                                    }
                                </div>
                            </div>
                            @if (!notification.readAt) {
                                <span class="unread-dot" role="img" aria-label="Sin leer"></span>
                            }
                        </article>
                    }
                </section>
            } @else {
                <section class="empty card-coquette" aria-live="polite">
                    <div class="icon-tile icon-tile-lg icon-tile-emerald mx-auto">
                        <app-icon name="check-circle" [size]="28" />
                    </div>
                    <h2>Todo al día</h2>
                    <p>No tienes notificaciones nuevas por ahora.</p>
                </section>
            }
        </div>
    `,
    styles: [`
        :host {
            display: block;
            min-width: 0;
            font-family: var(--font-body, 'Quicksand', sans-serif);
        }
        .notifications-page {
            width: 100%;
            min-width: 0;
            max-width: 1100px;
            margin-inline: auto;
        }
        .secondary-button:disabled {
            opacity: .5;
            cursor: default;
            transform: none;
        }
        .summary {
            display: flex;
            min-width: 0;
            align-items: center;
            gap: .9rem;
            padding: 1rem 1.25rem;
            background: var(--nenis-surface-soft, #fff2f8);
        }
        .summary-count { flex: 0 0 auto; }
        .summary strong {
            display: block;
            color: var(--nenis-ink-strong, #831843);
            font-size: 1.35rem;
            font-weight: 800;
            line-height: 1;
        }
        .summary span {
            color: var(--nenis-muted, #93627e);
            font-size: .72rem;
            font-weight: 600;
        }
        .summary p {
            max-width: 58ch;
            margin: 0 0 0 auto;
            color: var(--nenis-muted, #93627e);
            font-size: .78rem;
            font-weight: 600;
            line-height: 1.5;
        }
        .notification-list {
            display: grid;
            min-width: 0;
            gap: .75rem;
        }
        .notification {
            display: flex;
            min-width: 0;
            align-items: flex-start;
            gap: .9rem;
            padding: 1rem 1.15rem;
        }
        .notification.unread {
            border-color: rgba(244, 114, 182, 0.55);
            background: #fff5fa;
        }
        .notification-copy {
            flex: 1;
            min-width: 0;
        }
        .notification-top {
            display: flex;
            min-width: 0;
            align-items: baseline;
            justify-content: space-between;
            gap: .7rem;
        }
        .notification h2 {
            margin: 0;
            min-width: 0;
            color: var(--nenis-ink-strong, #831843);
            font-family: var(--font-headings, 'Quicksand', sans-serif);
            font-size: .92rem;
            font-weight: 800;
            overflow-wrap: anywhere;
        }
        .notification time {
            flex: 0 1 auto;
            color: var(--nenis-muted, #93627e);
            font-size: .7rem;
            font-weight: 600;
            text-align: right;
        }
        .notification p {
            margin: .3rem 0 0;
            color: var(--nenis-ink, #5a2645);
            font-size: .82rem;
            line-height: 1.55;
            overflow-wrap: anywhere;
        }
        .notification-actions {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: .5rem;
            margin-top: .5rem;
        }
        .notification-link {
            display: inline-flex;
            min-height: 44px;
            align-items: center;
            gap: .35rem;
            color: var(--brand-primary-600, #db2777);
            font-size: .78rem;
            font-weight: 800;
            text-decoration: none;
        }
        .notification-link:hover { text-decoration: underline; }
        .mark-read-button {
            display: inline-flex;
            min-height: 44px;
            align-items: center;
            justify-content: center;
            gap: .35rem;
            padding: .5rem .9rem;
            border: 1px solid var(--nenis-border, rgba(239, 190, 215, 0.65));
            border-radius: .9rem;
            color: var(--nenis-ink-strong, #831843);
            background: var(--nenis-surface-soft, #fff2f8);
            font: 700 .74rem var(--font-body, 'Quicksand', sans-serif);
            cursor: pointer;
            transition: background-color 160ms ease, border-color 160ms ease;
        }
        .mark-read-button:hover {
            background: #fce7f3;
            border-color: #f9a8d4;
        }
        .unread-dot {
            width: .55rem;
            height: .55rem;
            flex: 0 0 .55rem;
            margin-top: .45rem;
            border-radius: 50%;
            background: var(--brand-primary-600, #db2777);
        }
        .loading, .empty {
            padding: 3.5rem 1rem;
            color: var(--nenis-muted, #93627e);
            text-align: center;
            font-size: .84rem;
        }
        .empty h2 {
            margin: .85rem 0 0;
            color: var(--nenis-ink-strong, #831843);
            font-size: 1.05rem;
            font-weight: 800;
        }
        .empty p {
            margin: .3rem 0 0;
            font-size: .8rem;
        }
        @media (max-width: 640px) {
            .secondary-button { width: 100%; }
            .summary { align-items: flex-start; flex-wrap: wrap; padding: .95rem; }
            .summary p { width: 100%; margin-left: 0; }
            .notification { gap: .7rem; padding: .9rem; }
            .notification-top { align-items: flex-start; flex-direction: column; gap: .2rem; }
            .notification-actions { align-items: stretch; flex-direction: column; }
            .notification-link, .mark-read-button { width: 100%; justify-content: center; }
        }
    `]
})
export class NotificationsComponent {
    private readonly api = inject(ApiService);
    private readonly toast = inject(ToastService);
    private readonly auth = inject(AuthService);
    readonly notifications = signal<BuyerNotificationDto[]>([]);
    readonly unreadCount = signal(0);
    readonly loading = signal(true);

    private readonly businessNotificationsEffect = effect(onCleanup => {
        const businessId = this.auth.activeBusinessId();
        if (businessId === null) {
            this.notifications.set([]);
            this.unreadCount.set(0);
            this.loading.set(false);
            return;
        }

        this.loading.set(true);
        const subscription = this.api.getNotifications('seller', businessId).subscribe({
            next: items => {
                this.notifications.set(items);
                this.unreadCount.set(items.filter(item => !item.readAt).length);
                this.loading.set(false);
            },
            error: () => {
                this.loading.set(false);
                this.toast.error('No pudimos cargar tus notificaciones.');
            }
        });
        onCleanup(() => subscription.unsubscribe());
    });

    markRead(notification: BuyerNotificationDto): void {
        if (notification.readAt) return;
        const businessId = this.auth.getActiveBusinessId();
        if (businessId === null) return;
        this.api.markNotificationRead(notification.id, 'seller', businessId).subscribe({
            next: () => {
                this.notifications.update(items => items.map(item => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item));
                this.unreadCount.update(count => Math.max(0, count - 1));
            }
        });
    }

    markAllRead(): void {
        const businessId = this.auth.getActiveBusinessId();
        if (businessId === null) return;
        this.api.markAllNotificationsRead('seller', businessId).subscribe({
            next: () => {
                const now = new Date().toISOString();
                this.notifications.update(items => items.map(item => ({ ...item, readAt: item.readAt || now })));
                this.unreadCount.set(0);
                this.toast.success('Actividad marcada como leída.');
            }
        });
    }

    iconFor(tag: string): AppIconName {
        const icons: Record<string, AppIconName> = {
            OrderStatus: 'package',
            Delivery: 'truck',
            Payment: 'coins',
            System: 'bell'
        };
        return icons[tag] || 'sparkles';
    }

    tileClassFor(tag: string): string {
        const classes: Record<string, string> = {
            OrderStatus: '',
            Delivery: 'icon-tile-sky',
            Payment: 'icon-tile-emerald',
            System: 'icon-tile-violet'
        };
        return classes[tag] || '';
    }
}
