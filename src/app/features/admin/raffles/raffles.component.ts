import { Component, inject, signal, OnInit, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { RaffleService } from '../../../core/services/raffle.service';
import { ToastService } from '../../../core/services/toast.service';
import { RaffleSummaryDto } from '../../../core/models';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../../shared/components/app-icon/app-icon.registry';
import { RuletasComponent } from '../ruletas/ruletas.component';
import { gsap } from 'gsap';

@Component({
    selector: 'app-raffles',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink, AppIconComponent, RuletasComponent],
    template: `
        <div class="relative min-w-0 overflow-hidden -m-4 lg:-m-8 p-4 lg:p-8">
            <div class="absolute inset-0 pointer-events-none z-[-1] overflow-hidden" aria-hidden="true">
                <div class="absolute inset-0 bg-gradient-to-br from-pink-50/60 via-purple-50/40 to-rose-50/60"></div>
                <div class="absolute -top-20 -left-16 h-64 w-64 rounded-full bg-pink-200/35 blur-3xl"></div>
                <div class="absolute top-1/3 -right-16 h-72 w-72 rounded-full bg-purple-200/30 blur-3xl"></div>
                <div class="absolute bottom-10 left-1/4 h-56 w-56 rounded-full bg-rose-200/30 blur-3xl"></div>
            </div>

            <div class="space-y-6 relative z-10 max-w-7xl mx-auto">
                <!-- Selector de modo: Ruletas de Gala vs Sorteos con Boletos -->
                <div class="flex flex-wrap items-center justify-between gap-4">
                    <div class="inline-flex flex-wrap p-1.5 rounded-full bg-white/85 backdrop-blur-md border border-pink-200/80 shadow-sm gap-1">
                        <button type="button"
                                (click)="setMode('gala')"
                                class="inline-flex items-center gap-2 min-h-11 px-4 sm:px-5 py-2.5 rounded-full text-sm font-extrabold transition-all cursor-pointer touch-manipulation"
                                [class]="activeMode() === 'gala'
                                  ? 'bg-gradient-to-r from-pink-600 to-rose-500 text-white shadow-md shadow-pink-200'
                                  : 'text-pink-800 hover:bg-pink-50'">
                            <app-icon name="disc" [size]="17" />
                            <span>Ruletas en Vivo (Consentidas)</span>
                        </button>
                        <button type="button"
                                (click)="setMode('boletos')"
                                class="inline-flex items-center gap-2 min-h-11 px-4 sm:px-5 py-2.5 rounded-full text-sm font-extrabold transition-all cursor-pointer touch-manipulation"
                                [class]="activeMode() === 'boletos'
                                  ? 'bg-gradient-to-r from-pink-600 to-rose-500 text-white shadow-md shadow-pink-200'
                                  : 'text-pink-800 hover:bg-pink-50'">
                            <app-icon name="ticket" [size]="17" />
                            <span>Sorteos con Boletos</span>
                            @if (raffles().length > 0) {
                                <span class="ml-1 px-2 py-0.5 rounded-full text-[11px]"
                                      [class]="activeMode() === 'boletos' ? 'bg-white/25 text-white' : 'bg-pink-100 text-pink-700'">
                                    {{ raffles().length }}
                                </span>
                            }
                        </button>
                    </div>

                    @if (activeMode() === 'boletos') {
                        <button routerLink="/admin/raffles/new" class="btn-coquette btn-pink min-h-11 px-6 py-2.5 rounded-full shadow-lg font-extrabold">
                            <app-icon name="plus" [size]="17" />
                            <span>Crear Nuevo Sorteo</span>
                        </button>
                    }
                </div>

                @if (activeMode() === 'gala') {
                    <app-ruletas />
                } @else {
                <div class="page-header animate-slide-down">
                    <div class="page-title-group">
                        <span class="icon-tile icon-tile-lg" aria-hidden="true">
                            <app-icon name="ticket" [size]="26" />
                        </span>
                        <div class="min-w-0">
                            <p class="page-eyebrow">Fidelidad y premios</p>
                            <h1 class="page-title">Sorteos con Boletos</h1>
                            <p class="page-subtitle">Gestiona sorteos por boletos y premia a tu comunidad con estilo</p>
                        </div>
                    </div>
                </div>

                <!-- Quick Stats -->
                <div class="grid grid-cols-3 gap-2.5 sm:gap-4 md:gap-6 animate-slide-up">
                    <div class="card-coquette p-3 sm:p-4 md:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4 group">
                        <span class="icon-tile group-hover:scale-105 transition-transform" aria-hidden="true">
                            <app-icon name="sparkles" [size]="20" />
                        </span>
                        <div>
                            <p class="text-lg sm:text-xl md:text-2xl font-extrabold leading-tight text-pink-900">{{ activeCount() }}</p>
                            <p class="text-[10px] sm:text-xs font-bold text-pink-600 uppercase leading-tight">Sorteos activos</p>
                        </div>
                    </div>
                    <div class="card-coquette p-3 sm:p-4 md:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4 group">
                        <span class="icon-tile icon-tile-violet group-hover:scale-105 transition-transform" aria-hidden="true">
                            <app-icon name="users" [size]="20" />
                        </span>
                        <div>
                            <p class="text-lg sm:text-xl md:text-2xl font-extrabold leading-tight text-pink-900">{{ totalParticipants() }}</p>
                            <p class="text-[10px] sm:text-xs font-bold text-purple-600 uppercase leading-tight">Participantes</p>
                        </div>
                    </div>
                    <div class="card-coquette p-3 sm:p-4 md:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4 group">
                        <span class="icon-tile icon-tile-amber group-hover:scale-105 transition-transform" aria-hidden="true">
                            <app-icon name="trophy" [size]="20" />
                        </span>
                        <div>
                            <p class="text-lg sm:text-xl md:text-2xl font-extrabold leading-tight text-pink-900">{{ completedCount() }}</p>
                            <p class="text-[10px] sm:text-xs font-bold text-rose-600 uppercase leading-tight">Completados</p>
                        </div>
                    </div>
                </div>

                <div class="card-coquette p-5 sm:p-6 animate-slide-up delay-100">
                    <div class="flex flex-wrap gap-4 sm:gap-6 items-end">
                        <div class="w-full min-w-0 flex-1 sm:min-w-[280px] relative">
                            <label class="label-coquette text-pink-800 font-bold mb-2 inline-flex items-center gap-1.5">
                                <app-icon name="search" [size]="14" /> Filtrar por nombre
                            </label>
                            <div class="relative group">
                                <span class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-pink-400 group-focus-within:text-pink-600 transition-colors">
                                    <app-icon name="search" [size]="16" />
                                </span>
                                <input class="input-coquette min-h-11 pl-11 text-[16px] bg-white/80 focus:bg-white focus:ring-4 focus:ring-pink-200/50"
                                       placeholder="Buscar sorteo..."
                                       [(ngModel)]="searchQuery" (ngModelChange)="applyFilters()" />
                            </div>
                        </div>

                        <div class="w-full sm:w-64">
                            <label class="label-coquette text-pink-800 font-bold mb-2 inline-flex items-center gap-1.5">
                                <app-icon name="filter" [size]="14" /> Estado Actual
                            </label>
                            <select class="input-coquette min-h-11 py-2 text-[16px] bg-white/80" [(ngModel)]="statusFilter" (change)="loadRaffles()">
                                <option value="">Todos los estados</option>
                                <option value="Draft">Borradores</option>
                                <option value="Active">Sorteos Activos</option>
                                <option value="Completed">Finalizados</option>
                                <option value="Cancelled">Cancelados</option>
                            </select>
                        </div>
                    </div>
                </div>

                @if (loading()) {
                    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        @for (i of [1,2,3,4,5,6]; track i) {
                            <div class="shimmer h-80 rounded-3xl"></div>
                        }
                    </div>
                } @else {
                    @if (filteredRaffles().length === 0) {
                        <div class="card-coquette p-12 sm:p-16 text-center animate-fade-in border-dashed border-2 border-pink-200/80">
                            <div class="icon-tile icon-tile-lg mx-auto mb-5" aria-hidden="true">
                                <app-icon name="gift" [size]="28" />
                            </div>
                            <p class="text-2xl sm:text-3xl font-extrabold text-pink-900">¿Lista para premiar a tus clientas?</p>
                            <p class="text-pink-600 font-medium mt-3 max-w-md mx-auto">No encontramos sorteos que coincidan con tu búsqueda. Crea uno nuevo y sorprende a tu comunidad.</p>
                            <button routerLink="/admin/raffles/new" class="mt-7 btn-coquette btn-pink min-h-11">
                                <app-icon name="plus" [size]="16" /> Crear mi primer sorteo
                            </button>
                        </div>
                    } @else {
                        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            @for (raffle of filteredRaffles(); track raffle.id) {
                                <div class="raffle-card card-coquette p-0 overflow-hidden hover:border-pink-300 transition-all duration-300 cursor-pointer group flex flex-col h-full relative"
                                     [routerLink]="'/admin/raffles/' + raffle.id">
                                    
                                    <!-- Delete Button -->
                                    <button (click)="deleteRaffle(raffle.id, $event)" 
                                            aria-label="Eliminar sorteo"
                                            class="absolute top-3.5 left-3.5 z-20 w-10 h-10 rounded-full bg-white/90 backdrop-blur-md border border-rose-100 text-rose-500 flex items-center justify-center shadow-md hover:bg-rose-500 hover:text-white transition-all duration-300 opacity-100 sm:opacity-0 group-hover:opacity-100">
                                        <app-icon name="trash" [size]="16" />
                                    </button>

                                    <div class="h-48 overflow-hidden relative shrink-0">
                                        @if (raffle.imageUrl) {
                                            <img [src]="raffle.imageUrl" [alt]="raffle.name"
                                                 class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                                        } @else {
                                            <div class="w-full h-full bg-gradient-to-br from-pink-100 via-rose-50 to-purple-100 flex items-center justify-center">
                                                <span class="icon-tile icon-tile-lg group-hover:scale-110 transition-transform duration-300">
                                                    <app-icon name="gift" [size]="30" />
                                                </span>
                                            </div>
                                        }
                                        <div class="absolute inset-0 bg-gradient-to-t from-pink-950/65 via-transparent to-transparent opacity-70 group-hover:opacity-85 transition-opacity"></div>
                                        <div class="absolute top-3.5 right-3.5">
                                            <span class="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-3 py-1.5 rounded-full backdrop-blur-md shadow-sm"
                                                  [class]="getStatusBadgeClass(raffle.status)">
                                                <app-icon [name]="getStatusIcon(raffle.status)" [size]="12" />
                                                {{ getStatusLabel(raffle.status) }}
                                            </span>
                                        </div>
                                        <div class="absolute bottom-4 left-4 right-4">
                                            <h3 class="text-white font-extrabold text-xl drop-shadow-md truncate">{{ raffle.name }}</h3>
                                            <p class="text-pink-100 text-[10px] font-bold uppercase tracking-widest mt-0.5">{{ getRaffleDate(raffle.raffleDate) }}</p>
                                        </div>
                                    </div>

                                    <div class="p-5 space-y-4 flex-1 flex flex-col justify-between">
                                        <div class="flex items-center justify-between gap-2">
                                            <div class="flex items-center gap-2.5">
                                                <span class="icon-tile icon-tile-sm" aria-hidden="true">
                                                    <app-icon name="users" [size]="16" />
                                                </span>
                                                <div>
                                                    <p class="text-[10px] font-bold text-pink-400 uppercase leading-none">Audiencia</p>
                                                    <p class="text-sm font-extrabold text-pink-900 leading-tight mt-0.5">{{ raffle.participantCount }} Participantes</p>
                                                </div>
                                            </div>
                                            @if (raffle.winnerName) {
                                                <div class="text-right min-w-0">
                                                    <p class="text-[10px] font-bold text-purple-400 uppercase leading-none">Ganadora</p>
                                                    <p class="text-sm font-extrabold text-purple-700 flex items-center gap-1 justify-end leading-tight mt-0.5 truncate">
                                                        <app-icon name="trophy" [size]="14" class="text-amber-500" />
                                                        <span class="truncate">{{ raffle.winnerName }}</span>
                                                    </p>
                                                </div>
                                            }
                                        </div>

                                        <div class="pt-3.5 border-t border-pink-100 flex items-center justify-between text-[11px] font-bold text-pink-500 uppercase tracking-wider">
                                            <div class="flex items-center gap-1.5">
                                                <app-icon name="clapperboard" [size]="15" />
                                                {{ getAnimationLabel(raffle.animationType) }}
                                            </div>
                                            <span class="inline-flex items-center gap-1 text-pink-600 group-hover:translate-x-1 transition-transform">
                                                Ver detalle <app-icon name="arrow-right" [size]="14" />
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            }
                        </div>
                    }
                }
                }
            </div>
        </div>
    `
})
export class RafflesComponent implements OnInit, AfterViewInit {
    private readonly raffleService = inject(RaffleService);
    private readonly toast = inject(ToastService);
    private readonly router = inject(Router);

    activeMode = signal<'gala' | 'boletos'>('gala');
    raffles = signal<RaffleSummaryDto[]>([]);
    loading = signal(true);
    searchQuery = signal('');
    statusFilter = signal('');

    filteredRaffles = signal<RaffleSummaryDto[]>([]);

    activeCount = signal(0);
    totalParticipants = signal(0);
    completedCount = signal(0);

    ngOnInit() {
        this.loadRaffles();
    }

    ngAfterViewInit() {
        if (this.activeMode() === 'boletos') {
            this.animateCards();
        }
    }

    setMode(mode: 'gala' | 'boletos') {
        this.activeMode.set(mode);
        if (mode === 'boletos') {
            this.animateCards();
        }
    }

    animateCards() {
        setTimeout(() => {
            if (typeof document === 'undefined' || document.querySelectorAll('.raffle-card').length === 0) {
                return;
            }
            gsap.from('.raffle-card', {
                y: 60,
                opacity: 0,
                duration: 0.8,
                stagger: 0.1,
                ease: 'back.out(1.5)',
                clearProps: 'all'
            });
        }, 100);
    }

    loadRaffles() {
        this.loading.set(true);
        const status = this.statusFilter();
        this.raffleService.getRaffles(status || undefined).subscribe({
            next: (data) => {
                this.raffles.set(data);
                this.updateStats(data);
                this.applyFilters();
                this.loading.set(false);
                this.animateCards();
            },
            error: (err) => {
                this.toast.error('Error al cargar sorteos');
                this.loading.set(false);
            }
        });
    }

    updateStats(data: RaffleSummaryDto[]) {
        this.activeCount.set(data.filter(r => r.status === 'Active').length);
        this.totalParticipants.set(data.reduce((acc, curr) => acc + curr.participantCount, 0));
        this.completedCount.set(data.filter(r => r.status === 'Completed').length);
    }

    applyFilters() {
        let result = this.raffles();
        const search = this.searchQuery().toLowerCase();
        if (search) {
            result = result.filter(r => r.name.toLowerCase().includes(search));
        }
        this.filteredRaffles.set(result);
    }

    deleteRaffle(id: string, event: Event) {
        event.preventDefault();
        event.stopPropagation();
        
        if (confirm('¿Estás segura de que deseas eliminar este sorteo? Esta acción no se puede deshacer.')) {
            this.raffleService.deleteRaffle(id).subscribe({
                next: () => {
                    this.toast.success('Sorteo eliminado con éxito');
                    this.loadRaffles();
                },
                error: () => {
                    this.toast.error('Error al eliminar el sorteo');
                }
            });
        }
    }

    getStatusBadgeClass(status: string): string {
        switch (status) {
            case 'Draft': return 'bg-yellow-100 text-yellow-700 border border-yellow-200';
            case 'Active': return 'bg-green-100 text-green-700 border border-green-200';
            case 'Completed': return 'bg-purple-100 text-purple-700 border border-purple-200';
            case 'Cancelled': return 'bg-gray-100 text-gray-700 border border-gray-200';
            default: return 'bg-gray-100 text-gray-700 border border-gray-200';
        }
    }

    getStatusLabel(status: string): string {
        switch (status) {
            case 'Draft': return 'Borrador';
            case 'Active': return 'Activo';
            case 'Completed': return 'Completado';
            case 'Cancelled': return 'Cancelado';
            default: return status;
        }
    }

    getStatusIcon(status: string): AppIconName {
        switch (status) {
            case 'Draft': return 'edit';
            case 'Active': return 'check-circle';
            case 'Completed': return 'trophy';
            case 'Cancelled': return 'ban';
            default: return 'info';
        }
    }

    getRaffleDate(dateStr: string): string {
        const date = new Date(dateStr);
        return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    getAnimationLabel(type: string): string {
        switch (type) {
            case 'roulette': return 'Ruleta giratoria';
            case 'slot': return 'Slot machine';
            case 'confetti': return 'Confetti';
            default: return type;
        }
    }
}
