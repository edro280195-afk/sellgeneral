import { Component, inject, signal, OnInit, ElementRef, ViewChild } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { DashboardDto } from '../../../core/models';
import { ThemeService } from '../../../core/services/theme.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../../shared/components/app-icon/app-icon.registry';
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

@Component({
  selector: 'app-dashboard',
  imports: [CurrencyPipe, RouterLink, DatePipe, DecimalPipe, AppIconComponent],
  template: `
    <div class="dashboard-container page-shell space-y-6 lg:space-y-8">
      <!-- Hero del tenant con banner + nombre -->
      @if (theme.bannerUrl() || theme.name()) {
        <section class="tenant-hero card-coquette overflow-hidden">
          @if (theme.bannerUrl()) {
            <img [src]="theme.bannerUrl()" alt="Banner" class="tenant-banner">
          } @else {
            <div class="tenant-banner tenant-banner-fallback"></div>
          }
          <div class="tenant-hero-text">
            @if (theme.logoUrl()) {
              <img [src]="theme.logoUrl()" alt="Logo" class="tenant-logo">
            }
            <div>
              <p class="tenant-eyebrow">Tu negocio</p>
              <h2 class="tenant-name">{{ theme.name() || 'Mi negocio' }}</h2>
            </div>
          </div>
        </section>
      }

      <!-- Header -->
      <header class="page-header">
        <div class="page-title-group">
          <div class="icon-tile">
            <app-icon name="sparkles" [size]="22" />
          </div>
          <div class="min-w-0">
            <p class="page-eyebrow">Resumen General</p>
            <h1 class="page-title">Dashboard</h1>
          </div>
        </div>
      </header>

      @if (loading()) {
        <!-- Loading Shimmer -->
        <div class="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          @for (i of [1,2,3,4,5,6]; track i) {
            <div class="shimmer h-32 rounded-2xl"></div>
          }
        </div>
      } @else if (data()) {
        <!-- KPI Cards -->
        <div class="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          <!-- Total Orders -->
          <div class="kpi-card card-coquette p-5 relative overflow-hidden group">
            <div class="absolute top-0 right-0 w-20 h-20 bg-pink-100 rounded-full -translate-y-6 translate-x-6 group-hover:scale-150 transition-transform duration-500"></div>
            <div class="relative">
              <div class="flex items-center gap-2.5 mb-3">
                <span class="icon-tile icon-tile-sm">
                  <app-icon name="package" [size]="18" />
                </span>
                <span class="text-xs font-bold text-pink-800 uppercase tracking-wider">Pedidos Totales</span>
              </div>
              <p class="text-3xl font-bold text-pink-900 flex items-baseline gap-1 sm:text-4xl">
                <span>{{ data()?.totalOrders | number:'1.0-0' }}</span>
              </p>
              <div class="flex flex-wrap gap-3 mt-2 text-xs font-semibold">
                <span class="inline-flex items-center gap-1 text-emerald-700">
                  <app-icon name="check-circle" [size]="13" />
                  {{ data()!.deliveredOrders }} entregados
                </span>
                <span class="inline-flex items-center gap-1 text-amber-700">
                  <app-icon name="clock" [size]="13" />
                  {{ data()!.pendingOrders }} pendientes
                </span>
              </div>
            </div>
          </div>

          <!-- Revenue Today -->
          <div class="kpi-card card-coquette p-5 relative overflow-hidden group">
            <div class="absolute top-0 right-0 w-20 h-20 bg-emerald-100 rounded-full -translate-y-6 translate-x-6 group-hover:scale-150 transition-transform duration-500"></div>
            <div class="relative">
              <div class="flex items-center gap-2.5 mb-3">
                <span class="icon-tile icon-tile-sm icon-tile-emerald">
                  <app-icon name="banknote" [size]="18" />
                </span>
                <span class="text-xs font-bold text-emerald-800 uppercase tracking-wider">Ingresos Hoy</span>
              </div>
              <p class="text-3xl font-bold text-emerald-700 flex items-baseline gap-1 sm:text-4xl">
                <span class="text-2xl font-medium">$</span>
                <span>{{ data()?.revenueToday | number:'1.0-0' }}</span>
              </p>
            </div>
          </div>

          <!-- Revenue Month -->
          <div class="kpi-card card-coquette p-5 relative overflow-hidden group">
            <div class="absolute top-0 right-0 w-20 h-20 bg-violet-100 rounded-full -translate-y-6 translate-x-6 group-hover:scale-150 transition-transform duration-500"></div>
            <div class="relative">
              <div class="flex items-center gap-2.5 mb-3">
                <span class="icon-tile icon-tile-sm icon-tile-violet">
                  <app-icon name="coins" [size]="18" />
                </span>
                <span class="text-xs font-bold text-violet-800 uppercase tracking-wider">Ingresos del Mes</span>
              </div>
              <p class="text-3xl font-bold text-violet-700 flex items-baseline gap-1 sm:text-4xl">
                <span class="text-2xl font-medium">$</span>
                <span>{{ data()?.revenueMonth | number:'1.0-0' }}</span>
              </p>
            </div>
          </div>

          <!-- Total Clients -->
          <div class="kpi-card card-coquette p-5 relative overflow-hidden group">
            <div class="absolute top-0 right-0 w-20 h-20 bg-rose-100 rounded-full -translate-y-6 translate-x-6 group-hover:scale-150 transition-transform duration-500"></div>
            <div class="relative">
              <div class="flex items-center gap-2.5 mb-3">
                <span class="icon-tile icon-tile-sm icon-tile-rose">
                  <app-icon name="users" [size]="18" />
                </span>
                <span class="text-xs font-bold text-rose-800 uppercase tracking-wider">Total Clientas</span>
              </div>
              <p class="text-3xl font-bold text-rose-700 flex items-baseline gap-1 sm:text-4xl">
                <span>{{ data()?.totalClients | number:'1.0-0' }}</span>
              </p>
              <div class="flex flex-wrap gap-3 mt-2 text-xs font-semibold">
                <span class="inline-flex items-center gap-1 text-pink-700">
                  <app-icon name="flower" [size]="13" />
                  {{ data()!.clientsNueva }} nuevas
                </span>
                <span class="inline-flex items-center gap-1 text-violet-800">
                  <app-icon name="crown" [size]="13" />
                  {{ data()!.clientsFrecuente }} frecuentes
                </span>
              </div>
            </div>
          </div>

          <!-- Active Routes -->
          <div class="kpi-card card-coquette p-5 relative overflow-hidden group">
            <div class="absolute top-0 right-0 w-20 h-20 bg-sky-100 rounded-full -translate-y-6 translate-x-6 group-hover:scale-150 transition-transform duration-500"></div>
            <div class="relative">
              <div class="flex items-center gap-2.5 mb-3">
                <span class="icon-tile icon-tile-sm icon-tile-sky">
                  <app-icon name="truck" [size]="18" />
                </span>
                <span class="text-xs font-bold text-sky-800 uppercase tracking-wider">Rutas Activas</span>
              </div>
              <p class="text-3xl font-bold text-sky-700 flex items-baseline gap-1 sm:text-4xl">
                <span>{{ data()?.activeRoutes | number:'1.0-0' }}</span>
              </p>
            </div>
          </div>

          <!-- Pending Amount -->
          <a routerLink="/admin/reports" [queryParams]="{ tab: 'porCobrar' }"
             class="kpi-card card-coquette p-5 relative overflow-hidden group block cursor-pointer hover:-translate-y-1 transition-transform">
            <div class="absolute top-0 right-0 w-20 h-20 bg-amber-100 rounded-full -translate-y-6 translate-x-6 group-hover:scale-150 transition-transform duration-500"></div>
            <div class="relative">
              <div class="flex items-center gap-2.5 mb-3">
                <span class="icon-tile icon-tile-sm icon-tile-amber">
                  <app-icon name="wallet" [size]="18" />
                </span>
                <span class="text-xs font-bold text-amber-800 uppercase tracking-wider">Por Cobrar</span>
              </div>
              <p class="text-3xl font-bold text-amber-700 flex items-baseline gap-1 sm:text-4xl">
                <span class="text-2xl font-medium">$</span>
                <span>{{ data()?.pendingAmount | number:'1.0-0' }}</span>
              </p>
              <p class="text-xs font-bold text-amber-800 mt-2 inline-flex items-center gap-1">
                <span>Ver lista para cobrar</span>
                <app-icon name="arrow-right" [size]="14" />
              </p>
            </div>
          </a>
        </div>

        <!-- Charts & Activity Row -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- Monthly Sales Chart -->
          <div class="chart-container card-coquette p-6">
            <h3 class="text-base font-bold text-pink-900 mb-4 flex items-center gap-2.5">
              <span class="icon-tile icon-tile-sm">
                <app-icon name="trending-up" [size]="16" />
              </span>
              <span>Ventas por Mes</span>
            </h3>
            <div class="relative h-64">
              <canvas #salesChart></canvas>
            </div>
          </div>

          <!-- Recent Activity -->
          <div class="recent-activity-card card-coquette p-6 relative overflow-hidden">
             <!-- Background Decal -->
             <div class="absolute -right-5 -bottom-5 text-pink-400 opacity-[0.06] rotate-12 pointer-events-none">
               <app-icon name="sparkles" [size]="112" [strokeWidth]="1.2" />
             </div>

             <div class="flex items-center justify-between mb-4">
               <h3 class="text-base font-bold text-pink-900 flex items-center gap-2.5">
                 <span class="icon-tile icon-tile-sm">
                   <app-icon name="sparkles" [size]="16" />
                 </span>
                 <span>Actividad Reciente</span>
               </h3>
               <a routerLink="/admin/orders" class="inline-flex items-center gap-1 text-xs font-bold text-pink-700 hover:text-pink-600 transition-colors uppercase tracking-widest">
                 <span>Ver todo</span>
                 <app-icon name="chevron-right" [size]="14" />
               </a>
             </div>

             <div class="recent-orders-list space-y-3">
               @for (order of data()?.recentOrders; track order.id) {
                 <div class="recent-order-item p-3 rounded-2xl bg-white/60 border border-pink-100/70 hover:border-pink-200 transition-all flex items-center justify-between group">
                   <div class="flex min-w-0 flex-1 items-center gap-3">
                     <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform"
                          [class]="getStatusClass(order.status)">
                       <app-icon [name]="getStatusIcon(order.status)" [size]="18" />
                     </div>
                     <div class="min-w-0">
                       <p class="truncate text-sm font-bold leading-tight text-pink-900">{{ order.clientName }}</p>
                       <p class="truncate text-[11px] font-semibold uppercase tracking-tight text-pink-700/80">
                         {{ order.createdAt | date:'shortTime' }} · {{ order.orderType }}
                       </p>
                     </div>
                   </div>
                   <div class="shrink-0 text-right">
                     <p class="text-sm font-black text-pink-700">{{ order.total | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
                     <span class="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase" [class]="getStatusClass(order.status)">
                       {{ order.status }}
                     </span>
                   </div>
                 </div>
               } @empty {
                 <div class="flex flex-col items-center justify-center py-10 text-center">
                    <div class="icon-tile icon-tile-lg mb-3 opacity-80">
                      <app-icon name="inbox" [size]="26" />
                    </div>
                    <p class="text-xs font-semibold text-pink-800/70">Sin actividad reciente</p>
                 </div>
               }
             </div>
          </div>
        </div>

        <!-- Payment Methods & Quick Actions Row -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
           <!-- Payment Methods -->
           <div class="payment-methods-card card-coquette p-6">
            <h3 class="text-base font-bold text-pink-900 mb-4 flex items-center gap-2.5">
              <span class="icon-tile icon-tile-sm">
                <app-icon name="credit-card" [size]="16" />
              </span>
              <span>Métodos de Pago</span>
            </h3>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div class="text-center p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-100">
                <p class="text-2xl font-bold text-emerald-700">{{ data()!.totalCashOrders }}</p>
                <p class="text-xs text-emerald-800 font-semibold inline-flex items-center justify-center gap-1 mt-0.5">
                  <app-icon name="banknote" [size]="14" />
                  <span>Efectivo</span>
                </p>
                <p class="text-sm font-bold text-emerald-800 mt-0.5">{{ data()!.totalCashAmount | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
              </div>
              <div class="text-center p-3.5 rounded-2xl bg-sky-50/80 border border-sky-100">
                <p class="text-2xl font-bold text-sky-700">{{ data()!.totalTransferOrders }}</p>
                <p class="text-xs text-sky-800 font-semibold inline-flex items-center justify-center gap-1 mt-0.5">
                  <app-icon name="landmark" [size]="14" />
                  <span>Transferencia</span>
                </p>
                <p class="text-sm font-bold text-sky-700 mt-0.5">{{ data()!.totalTransferAmount | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
              </div>
              <div class="text-center p-3.5 rounded-2xl bg-violet-50/80 border border-violet-100">
                <p class="text-2xl font-bold text-violet-700">{{ data()!.totalDepositOrders }}</p>
                <p class="text-xs text-violet-800 font-semibold inline-flex items-center justify-center gap-1 mt-0.5">
                  <app-icon name="credit-card" [size]="14" />
                  <span>Otros</span>
                </p>
                <p class="text-sm font-bold text-violet-800 mt-0.5">{{ data()!.totalDepositAmount | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
              </div>
            </div>
            <div class="flex gap-8 justify-center pt-3 border-t border-pink-100">
              <div class="text-center">
                <p class="text-xl font-bold text-pink-700">{{ data()!.ordersDelivery }}</p>
                <p class="text-xs text-pink-800 font-semibold inline-flex items-center gap-1">
                  <app-icon name="truck" [size]="14" />
                  <span>Domicilio</span>
                </p>
              </div>
              <div class="text-center">
                <p class="text-xl font-bold text-violet-700">{{ data()!.ordersPickUp }}</p>
                <p class="text-xs text-violet-800 font-semibold inline-flex items-center gap-1">
                  <app-icon name="store" [size]="14" />
                  <span>Recoger</span>
                </p>
              </div>
            </div>
          </div>

          <!-- Quick Actions -->
          <div class="grid grid-cols-2 gap-4">
            <a routerLink="/admin/orders"
              class="quick-action card-coquette p-5 flex flex-col items-center justify-center gap-2.5 text-center hover:shadow-xl transition-all group cursor-pointer">
              <span class="icon-tile icon-tile-lg group-hover:scale-105 transition-transform">
                <app-icon name="package" [size]="24" />
              </span>
              <span class="text-sm font-bold text-pink-900">Pedidos</span>
            </a>
            <a routerLink="/admin/clients"
              class="quick-action card-coquette p-5 flex flex-col items-center justify-center gap-2.5 text-center hover:shadow-xl transition-all group cursor-pointer">
              <span class="icon-tile icon-tile-lg icon-tile-rose group-hover:scale-105 transition-transform">
                <app-icon name="users" [size]="24" />
              </span>
              <span class="text-sm font-bold text-pink-900">Clientas</span>
            </a>
            <a routerLink="/admin/routes"
              class="quick-action card-coquette p-5 flex flex-col items-center justify-center gap-2.5 text-center hover:shadow-xl transition-all group cursor-pointer">
              <span class="icon-tile icon-tile-lg icon-tile-sky group-hover:scale-105 transition-transform">
                <app-icon name="truck" [size]="24" />
              </span>
              <span class="text-sm font-bold text-pink-900">Rutas</span>
            </a>
            <a routerLink="/admin/reports"
              class="quick-action card-coquette p-5 flex flex-col items-center justify-center gap-2.5 text-center hover:shadow-xl transition-all group cursor-pointer">
              <span class="icon-tile icon-tile-lg icon-tile-violet group-hover:scale-105 transition-transform">
                <app-icon name="bar-chart" [size]="24" />
              </span>
              <span class="text-sm font-bold text-pink-900">Reportes</span>
            </a>
          </div>
        </div>

      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
      font-family: var(--font-body, 'Quicksand', sans-serif);
    }
    .tenant-hero {
        position: relative;
        padding: 0;
        border-radius: 1.75rem;
        overflow: hidden;
        min-height: 160px;
        display: flex;
        align-items: flex-end;
        background: linear-gradient(135deg, var(--brand-primary-100, #fdf2f8), var(--brand-primary-200, #fce7f3));
        border: 1px solid rgba(236, 72, 153, 0.2);
    }
    @media (max-width: 639px) {
        .tenant-hero { min-height: 120px; }
        .tenant-hero-text { padding: 0.875rem 1rem; }
        .tenant-name { font-size: 1.25rem; }
        .tenant-logo { width: 48px; height: 48px; }
    }
    .tenant-banner {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .tenant-banner-fallback {
        background:
            radial-gradient(circle at 20% 30%, rgba(255, 255, 255, 0.4), transparent 50%),
            linear-gradient(135deg, var(--brand-primary-300, #f9a8d4), var(--brand-primary-500, #ec4899));
    }
    .tenant-hero-text {
        position: relative;
        z-index: 1;
        display: flex;
        align-items: center;
        gap: 0.85rem;
        padding: 1.25rem 1.5rem;
        width: 100%;
        background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.35) 100%);
        color: white;
    }
    .tenant-logo {
        width: 56px;
        height: 56px;
        border-radius: 1rem;
        object-fit: cover;
        background: white;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);
    }
    .tenant-eyebrow {
        font-size: 0.65rem;
        font-weight: 800;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        opacity: 0.85;
        margin: 0;
    }
    .tenant-name {
        font-family: var(--font-headings, 'Quicksand', sans-serif);
        font-size: 1.6rem;
        font-weight: 900;
        margin: 0.1rem 0 0;
        text-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
    }
  `]
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);
  protected theme = inject(ThemeService);

  @ViewChild('salesChart') salesChartRef!: ElementRef<HTMLCanvasElement>;

  data = signal<DashboardDto | null>(null);
  loading = signal(true);

  private chartInstance: Chart | null = null;

  ngOnInit(): void {
    this.loadDashboard();
  }

  getStatusIcon(status: string): AppIconName {
    switch (status) {
      case 'Pending': return 'clock';
      case 'Confirmed': return 'heart';
      case 'InRoute': return 'truck';
      case 'Delivered': return 'check-circle';
      case 'Canceled': return 'x-circle';
      default: return 'package';
    }
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'Pending': return 'bg-amber-100 text-amber-800';
      case 'Confirmed': return 'bg-pink-100 text-pink-700';
      case 'InRoute': return 'bg-sky-100 text-sky-800';
      case 'Delivered': return 'bg-emerald-100 text-emerald-800';
      case 'Canceled': return 'bg-rose-100 text-rose-800';
      default: return 'bg-pink-50 text-pink-700';
    }
  }

  loadDashboard(): void {
    this.loading.set(true);
    this.api.getDashboard().subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
        setTimeout(() => this.buildChart(d), 100);
      },
      error: () => this.loading.set(false)
    });
  }

  private buildChart(d: DashboardDto): void {
    if (!this.salesChartRef?.nativeElement || !d.salesByMonth?.length) return;

    if (this.chartInstance) this.chartInstance.destroy();

    const ctx = this.salesChartRef.nativeElement.getContext('2d')!;
    const gradient = ctx.createLinearGradient(0, 0, 0, 250);
    gradient.addColorStop(0, 'rgba(236, 72, 153, 0.3)');
    gradient.addColorStop(1, 'rgba(236, 72, 153, 0.01)');

    this.chartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: d.salesByMonth.map(s => s.month),
        datasets: [{
          label: 'Ventas',
          data: d.salesByMonth.map(s => s.sales),
          borderColor: '#ec4899',
          backgroundColor: gradient,
          fill: true,
          tension: 0.4,
          borderWidth: 3,
          pointRadius: 5,
          pointBackgroundColor: '#ec4899',
          pointBorderColor: '#fff',
          pointBorderWidth: 2,
          pointHoverRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: this.prefersReducedMotion() ? false : { duration: 600 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#831843',
            titleFont: { family: 'Quicksand, system-ui, sans-serif' },
            bodyFont: { family: 'Quicksand, system-ui, sans-serif' },
            padding: 12,
            cornerRadius: 12,
            callbacks: {
              label: (c) => `$${Number(c.raw).toLocaleString('es-MX')}`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#9d174d', font: { family: 'Quicksand, system-ui, sans-serif', size: 11 } }
          },
          y: {
            grid: { color: 'rgba(249, 168, 212, 0.15)' },
            ticks: {
              color: '#9d174d',
              font: { family: 'Quicksand, system-ui, sans-serif', size: 11 },
              callback: (v) => `$${Number(v).toLocaleString('es-MX')}`
            }
          }
        }
      }
    });
  }

  private prefersReducedMotion(): boolean {
    return typeof window !== 'undefined'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
