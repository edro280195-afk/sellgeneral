import { Component, OnInit, OnDestroy, inject, signal, computed, effect, ViewChild, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { GoogleMap, MapMarker, MapPolyline } from '@angular/google-maps';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../../../../core/services/api.service';
import { ColoniaService } from '../../../../core/services/colonia.service';
import { ToastService } from '../../../../core/services/toast.service';
import { RouteOptimizerPreferenceService } from '../../../../core/services/route-optimizer-preference.service';
import {
    OrderSummaryDto,
    OrderConsolidationDto,
    ConsolidationOwnerSummaryDto,
    AvailableTandaDto,
    PreviewRouteResponse,
    PreviewStopDto,
    RouteDto,
    RouteDeliveryDto,
    RoutePackagesRequiredDto
} from '../../../../core/models';
import { getEffectiveDeliveryAddress } from '../../../../core/utils/address.util';
import { getRepeatedLocalities, sweepRouteByLocality } from './route-sweep.util';
import { AddressEditorV2Component } from '../../clients/address-editor-v2/address-editor-v2.component';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { Subject, Subscription, forkJoin } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

type StopKey = string; // "order:42" | "bag:7" | "tanda:guid"
type MobileView = 'list' | 'map' | 'route';
type OrderAgeFilter = 'all' | 'last15' | 'days16to30' | 'over30' | 'unknown';
type CandidateFilter = 'all' | 'selected' | 'failed' | 'no-packages' | 'no-coords' | 'tandas';

interface SecondSweepAudit {
    localities: string[];
    distanceBeforeMeters: number;
    distanceAfterMeters: number;
}

interface CandidateRow {
    key: StopKey;
    kind: 'Order' | 'Tanda';
    rawId: number | string;
    createdAt?: string | null;
    ageDays?: number | null;
    clientId?: number;
    clientName: string;
    phone?: string;
    address?: string;
    clientAddress?: string;
    addressNeedsReview?: boolean;
    latitude?: number | null;
    longitude?: number | null;
    deliveryInstructions?: string;
    hasCoords: boolean;
    packagesConfirmed?: boolean;
    packageCount?: number;
    consolidationId?: number;
    orderIds?: number[];
    orderCount?: number;
    total?: number;
    balanceDue?: number;
    owners?: ConsolidationOwnerSummaryDto[];
    isTandaPending: boolean;
    tandaName?: string;
    tandaWeek?: number;
    failedAttemptsCount: number;
    lastFailureReason?: string | null;
}

declare const google: any;

@Component({
    selector: 'app-route-builder',
    standalone: true,
    imports: [CommonModule, FormsModule, GoogleMap, MapMarker, MapPolyline, AddressEditorV2Component, AppIconComponent],
    schemas: [CUSTOM_ELEMENTS_SCHEMA],
    template: `
    <div class="min-h-screen min-w-0 bg-gradient-to-br from-pink-50 via-white to-rose-50 p-3 sm:p-6">

        <!-- HEADER + KPIS -->
        <div class="max-w-[1600px] mx-auto mb-4">
            <div class="flex items-center justify-between mb-4 flex-wrap gap-3">
                <div class="min-w-0">
                    <button type="button" (click)="goBack()" class="inline-flex items-center gap-1.5 min-h-11 -ml-1 px-1 text-pink-500 text-xs font-bold uppercase tracking-widest hover:text-pink-700 transition-colors">
                        <app-icon name="arrow-left" [size]="14" />
                        <span>Volver a Rutas</span>
                    </button>
                    <div class="page-title-group mt-1">
                        <span class="icon-tile" aria-hidden="true">
                            <app-icon [name]="isEditMode() ? 'refresh' : 'route'" [size]="22" />
                        </span>
                        <div class="min-w-0">
                            <h1 class="page-title">
                                {{ isEditMode() ? 'Re-armar Ruta' : 'Armado de Ruta' }}
                            </h1>
                            <p class="page-subtitle">
                                {{ isEditMode()
                                    ? 'Modifica las paradas pendientes. Las ya entregadas quedan fijas.'
                                    : 'Compara el recorrido por calles con el motor local de respaldo.' }}
                            </p>
                        </div>
                    </div>
                </div>

                <div class="flex items-center gap-2 flex-wrap">
                    @if (!isEditMode()) {
                        <input type="text"
                               [(ngModel)]="routeName"
                               maxlength="100"
                               placeholder="Nombre opcional (ej. Ruta Poniente)"
                               class="min-h-12 px-3.5 py-2 rounded-2xl border-2 border-pink-100 bg-white text-sm font-semibold text-pink-900 placeholder-pink-300 focus:outline-none focus:border-pink-300 w-56 sm:w-64" />
                    }
                    <button type="button"
                            (click)="save()"
                            [disabled]="!canSave()"
                            class="inline-flex items-center justify-center gap-2 min-h-12 px-6 sm:px-8 py-3 sm:py-3.5 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 text-white font-black text-sm shadow-lg shadow-pink-200 hover:shadow-xl hover:-translate-y-0.5 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:transform-none disabled:hover:shadow-none">
                        @if (saving()) {
                            <span>Guardando...</span>
                        } @else if (isEditMode()) {
                            <app-icon name="refresh" [size]="16" />
                            <span>Actualizar Ruta</span>
                        } @else {
                            <app-icon name="check" [size]="16" />
                            <span>Guardar Ruta</span>
                        }
                    </button>
                </div>
            </div>

            <!-- KPIs -->
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                <div class="card-coquette p-3 sm:p-4">
                    <p class="text-[10px] font-black text-pink-400 uppercase tracking-widest">Paradas</p>
                    <p class="text-xl sm:text-2xl font-black text-pink-900 inline-flex items-center gap-1.5">
                        <span>{{ (lockedStops().length + (preview()?.stops?.length ?? 0)) }}</span>
                        @if (lockedStops().length > 0) {
                            <span class="inline-flex items-center gap-0.5 text-xs font-semibold text-slate-400">
                                (<app-icon name="lock" [size]="12" />{{ lockedStops().length }})
                            </span>
                        }
                    </p>
                </div>
                <div class="card-coquette p-3 sm:p-4">
                    <p class="text-[10px] font-black text-pink-400 uppercase tracking-widest">Duración</p>
                    <p class="text-xl sm:text-2xl font-black text-pink-900">{{ formatDuration(preview()?.totalDurationSeconds ?? 0) }}</p>
                </div>
                <div class="card-coquette p-3 sm:p-4">
                    <p class="text-[10px] font-black text-pink-400 uppercase tracking-widest">Distancia</p>
                    <p class="text-xl sm:text-2xl font-black text-pink-900">{{ formatDistance(preview()?.totalDistanceMeters ?? 0) }}</p>
                </div>
                <div class="rounded-3xl p-3 sm:p-4 shadow-sm border"
                     [class.bg-white]="!isApproxOptimizer()" [class.border-pink-100/60]="!isApproxOptimizer()"
                     [class.bg-amber-50]="isApproxOptimizer()" [class.border-amber-300]="isApproxOptimizer()">
                    <p class="text-[10px] font-black uppercase tracking-widest"
                       [class.text-pink-400]="!isApproxOptimizer()" [class.text-amber-500]="isApproxOptimizer()">Motor</p>
                    <p class="text-xs sm:text-sm font-bold truncate inline-flex items-center gap-1"
                       [class.text-pink-700]="!isApproxOptimizer()" [class.text-amber-700]="isApproxOptimizer()">
                        @if (preview()?.optimizerSource === 'no-coords') {
                            <app-icon name="alert-triangle" [size]="14" class="shrink-0 text-amber-600" />
                        }
                        <span class="truncate">{{ optimizerLabel() }}</span>
                    </p>
                    @if (isApproxOptimizer()) {
                        <p class="text-[10px] text-amber-600 font-semibold mt-0.5 leading-tight">Sin distancias reales — revisa el orden</p>
                    }
                </div>
            </div>
        </div>

        <!-- SELECTOR DE MOTOR: ORS para calles reales y modo local para respaldo -->
        <section class="max-w-[1600px] mx-auto mb-4" aria-labelledby="routeEngineTitle">
            <div class="card-coquette p-4 sm:p-5">
                <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div class="flex min-w-0 items-start gap-3">
                        <span class="icon-tile icon-tile-violet" aria-hidden="true">
                            <app-icon name="route" [size]="20" />
                        </span>
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2">
                                <h2 id="routeEngineTitle" class="text-sm font-black text-pink-900 sm:text-base">Motor para ordenar la ruta</h2>
                                <span class="rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide"
                                      [class.bg-violet-100]="useRoadOptimizer()"
                                      [class.text-violet-700]="useRoadOptimizer()"
                                      [class.bg-pink-100]="!useRoadOptimizer()"
                                      [class.text-pink-700]="!useRoadOptimizer()">
                                    {{ useRoadOptimizer() ? 'Por calles · ORS' : 'Motor local · respaldo' }}
                                </span>
                            </div>
                            <p class="mt-1 text-xs leading-relaxed text-pink-500 sm:text-sm">
                                {{ useRoadOptimizer()
                                    ? 'Calcula con calles reales. Si ORS no está disponible, conserva todas las paradas y cambia al modo local.'
                                    : 'Usa el cálculo local sin costo; no hace llamadas a ORS.' }}
                            </p>
                        </div>
                    </div>
                    <button type="button" role="switch"
                            [attr.aria-checked]="useRoadOptimizer()"
                            [attr.aria-label]="useRoadOptimizer() ? 'Desactivar optimización por calles y usar motor local' : 'Activar optimización por calles con OpenRouteService'"
                            [disabled]="saving()"
                            (click)="toggleRoadOptimizer()"
                            class="inline-flex min-h-12 shrink-0 items-center gap-3 self-end rounded-2xl border border-pink-100 bg-pink-50/60 px-3 py-2 text-left shadow-inner transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto">
                        <span class="text-[11px] font-black" [class.text-violet-700]="useRoadOptimizer()" [class.text-pink-600]="!useRoadOptimizer()">
                            {{ useRoadOptimizer() ? 'ACTIVADO' : 'APAGADO' }}
                        </span>
                        <span class="relative h-7 w-12 rounded-full transition-colors"
                              [class.bg-violet-400]="useRoadOptimizer()"
                              [class.bg-pink-200]="!useRoadOptimizer()">
                            <span class="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform"
                                  [class.translate-x-6]="useRoadOptimizer()"
                                  [class.translate-x-1]="!useRoadOptimizer()"></span>
                        </span>
                    </button>
                </div>
                <p class="mt-3 border-t border-pink-50 pt-3 text-[11px] leading-relaxed text-pink-400 sm:text-xs">
                    Google Maps sigue mostrando el mapa y la geocodificación existente no cambia. El switch solo cambia cómo se ordenan las paradas.
                    Al activar ORS, el API envía únicamente coordenadas de las paradas seleccionadas; no manda nombres, teléfonos ni saldos.
                </p>
            </div>
        </section>

        <!-- ALERT: optimización aproximada o segundo barrido -->
        @if (isApproxOptimizer()) {
            <div class="max-w-[1600px] mx-auto mb-4">
                <div class="bg-amber-50 border-2 border-amber-300 rounded-3xl p-4 sm:p-5 shadow-sm">
                    <div class="flex items-start gap-3 sm:gap-4">
                        <span class="icon-tile icon-tile-sm icon-tile-amber shrink-0" aria-hidden="true">
                            <app-icon name="ruler" [size]="18" />
                        </span>
                        <div class="flex-1 min-w-0">
                            <h3 class="font-black text-amber-900 mb-1 text-sm sm:text-base">
                                {{ secondSweepAudit() ? 'Orden ajustado por colonia' : 'Ruta calculada en modo aproximado' }}
                            </h3>
                            <p class="text-xs sm:text-sm text-amber-700">
                                @if (secondSweepAudit()) {
                                    El segundo barrido agrupó colonias por cercanía geográfica. La distancia es en línea recta y el tiempo usa una velocidad fija de 25 km/h; confirma el recorrido en el mapa.
                                } @else if (preview()?.optimizerMessage) {
                                    {{ preview()?.optimizerMessage }}
                                } @else {
                                    El motor local estima distancias en línea recta, no por calles reales.
                                }
                                @if (!secondSweepAudit()) {
                                    Revisa el orden antes de guardar. Puedes alternar ORS arriba cuando gustes.
                                }
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        }

        <!-- ALERT: clientas sin coords -->
        @if (selectedWithoutCoords().length > 0) {
            <div class="max-w-[1600px] mx-auto mb-4">
                <div class="bg-amber-50 border-2 border-amber-200 rounded-3xl p-4 sm:p-5 shadow-sm">
                    <div class="flex items-start gap-3 sm:gap-4">
                        <span class="icon-tile icon-tile-sm icon-tile-amber shrink-0" aria-hidden="true">
                            <app-icon name="alert-triangle" [size]="18" />
                        </span>
                        <div class="flex-1 min-w-0">
                            <h3 class="font-black text-amber-900 mb-1 text-sm sm:text-base">
                                {{ selectedWithoutCoords().length }} {{ selectedWithoutCoords().length === 1 ? 'clienta sin coordenadas' : 'clientas sin coordenadas' }}
                            </h3>
                            <p class="text-xs sm:text-sm text-amber-700 mb-2">No se puede optimizar bien sin ubicación. Geocodifica automático o ubica el pin manualmente:</p>
                            <div class="flex flex-wrap gap-1.5 mb-3">
                                @for (row of selectedWithoutCoords(); track row.key) {
                                    <span class="px-2.5 py-1 bg-amber-100 text-amber-800 text-[11px] font-bold rounded-full">{{ row.clientName }}</span>
                                }
                            </div>
                            <button type="button" (click)="autoGeocodeSelected()"
                                    [disabled]="geocodingNow()"
                                    class="inline-flex items-center gap-1.5 min-h-11 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-amber-500 text-white font-black text-xs uppercase tracking-wider shadow-sm hover:bg-amber-600 active:scale-95 transition-all disabled:opacity-60">
                                <app-icon name="wand" [size]="15" />
                                <span>{{ geocodingNow() ? 'Geocodificando...' : 'Geocodificar automático' }}</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        }

        <!-- ALERT: pedidos con dirección alterna (revisar pin) -->
        @if (selectedAddressReview().length > 0) {
            <div class="max-w-[1600px] mx-auto mb-4">
                <div class="rounded-3xl border-2 border-violet-200 bg-violet-50 p-4 shadow-sm sm:p-5">
                    <h3 class="mb-1 text-sm font-black text-violet-900 sm:text-base">
                        Revisar ubicación de {{ selectedAddressReview().length }} {{ selectedAddressReview().length === 1 ? 'pedido' : 'pedidos' }}
                    </h3>
                    <p class="mb-2 text-xs leading-relaxed text-violet-700 sm:text-sm">
                        Usan una dirección alterna. Confirma que el pin del mapa corresponda a esa dirección antes de guardar.
                    </p>
                    <div class="flex flex-wrap gap-1.5">
                        @for (row of selectedAddressReview(); track row.key) {
                            <button type="button" (click)="focusOnCandidate(row)"
                                    class="inline-flex items-center gap-1.5 min-h-11 rounded-full bg-white border border-violet-100 px-3 py-1.5 text-[11px] font-bold text-violet-700 shadow-sm hover:bg-violet-100/60 transition-colors">
                                <app-icon name="map-pin" [size]="13" />
                                <span>{{ row.clientName }}</span>
                            </button>
                        }
                    </div>
                </div>
            </div>
        }

        <!-- MOBILE TABS -->
        <div class="max-w-[1600px] mx-auto mb-3 lg:hidden">
            <div class="bg-white rounded-2xl p-1 border border-pink-100/60 shadow-sm grid grid-cols-3 gap-1">
                <button type="button" (click)="mobileView.set('list')"
                        [class.bg-pink-500]="mobileView() === 'list'" [class.text-white]="mobileView() === 'list'"
                        [class.text-pink-500]="mobileView() !== 'list'"
                        class="inline-flex items-center justify-center gap-1.5 min-h-11 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all">
                    <app-icon name="clipboard" [size]="14" />
                    <span>Lista ({{ selected().size }})</span>
                </button>
                <button type="button" (click)="mobileView.set('map')"
                        [class.bg-pink-500]="mobileView() === 'map'" [class.text-white]="mobileView() === 'map'"
                        [class.text-pink-500]="mobileView() !== 'map'"
                        class="inline-flex items-center justify-center gap-1.5 min-h-11 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all">
                    <app-icon name="map" [size]="14" />
                    <span>Mapa</span>
                </button>
                <button type="button" (click)="mobileView.set('route')"
                        [class.bg-pink-500]="mobileView() === 'route'" [class.text-white]="mobileView() === 'route'"
                        [class.text-pink-500]="mobileView() !== 'route'"
                        class="inline-flex items-center justify-center gap-1.5 min-h-11 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all">
                    <app-icon name="sparkles" [size]="14" />
                    <span>Ruta ({{ lockedStops().length + (preview()?.stops?.length ?? 0) }})</span>
                </button>
            </div>
        </div>

        <!-- MAIN GRID -->
        <div class="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">

            <!-- LEFT: SIDEBAR CANDIDATOS -->
            <div class="lg:col-span-3 card-coquette overflow-hidden flex flex-col"
                 [class.hidden]="mobileView() !== 'list'" [class.lg:flex]="true">
                <div class="p-4 border-b border-pink-50">
                    <h2 class="text-base font-black text-pink-900 mb-3">Pendientes</h2>
                    <div class="relative">
                        <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-pink-400">
                            <app-icon name="search" [size]="16" />
                        </span>
                        <input type="text" [(ngModel)]="searchTerm" (ngModelChange)="onSearchChange()"
                               placeholder="Buscar clienta, dirección..."
                               class="w-full pl-9 pr-3 py-2.5 rounded-2xl border-2 border-pink-100 bg-pink-50/30 text-base sm:text-sm font-medium text-pink-900 placeholder-pink-300 focus:outline-none focus:border-pink-300 focus:bg-white transition-all">
                    </div>

                    <div class="grid grid-cols-2 gap-1.5 mt-3">
                        <button type="button" (click)="filterMode.set('all')"
                                [class.bg-pink-500]="filterMode() === 'all'" [class.text-white]="filterMode() === 'all'"
                                [class.bg-pink-50]="filterMode() !== 'all'" [class.text-pink-600]="filterMode() !== 'all'"
                                class="min-h-10 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all">
                            Todas ({{ candidates().length }})
                        </button>
                        <button type="button" (click)="filterMode.set('failed')"
                                [class.bg-rose-500]="filterMode() === 'failed'" [class.text-white]="filterMode() === 'failed'"
                                [class.bg-rose-50]="filterMode() !== 'failed'" [class.text-rose-600]="filterMode() !== 'failed'"
                                class="inline-flex items-center justify-center gap-1 min-h-10 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all">
                            <app-icon name="repeat" [size]="12" />
                            <span>Fallados ({{ failedCount() }})</span>
                        </button>
                        <button type="button" (click)="filterMode.set('no-coords')"
                                [class.bg-amber-500]="filterMode() === 'no-coords'" [class.text-white]="filterMode() === 'no-coords'"
                                [class.bg-amber-50]="filterMode() !== 'no-coords'" [class.text-amber-600]="filterMode() !== 'no-coords'"
                                class="min-h-10 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all">
                            Sin dir ({{ noCoordsCount() }})
                        </button>
                        <button type="button" (click)="filterMode.set('tandas')"
                                [class.bg-fuchsia-500]="filterMode() === 'tandas'" [class.text-white]="filterMode() === 'tandas'"
                                [class.bg-fuchsia-50]="filterMode() !== 'tandas'" [class.text-fuchsia-600]="filterMode() !== 'tandas'"
                                class="min-h-10 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all">
                            Tandas ({{ tandasCount() }})
                        </button>
                        <button type="button" (click)="filterMode.set('selected')"
                                [class.bg-pink-600]="filterMode() === 'selected'" [class.text-white]="filterMode() === 'selected'"
                                [class.bg-pink-50]="filterMode() !== 'selected'" [class.text-pink-600]="filterMode() !== 'selected'"
                                class="min-h-10 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all">
                            Elegidas ({{ selected().size }})
                        </button>
                        <button type="button" (click)="filterMode.set('no-packages')"
                                [class.bg-violet-600]="filterMode() === 'no-packages'" [class.text-white]="filterMode() === 'no-packages'"
                                [class.bg-violet-50]="filterMode() !== 'no-packages'" [class.text-violet-600]="filterMode() !== 'no-packages'"
                                class="min-h-10 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all">
                            Sin bolsas ({{ noPackagesCount() }})
                        </button>
                    </div>

                    <p class="mt-3 text-[10px] font-black uppercase tracking-widest text-pink-400">Fecha de creación</p>
                    <div class="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3" aria-label="Filtrar pedidos por antigüedad">
                        <button type="button" [attr.aria-pressed]="ageFilter() === 'all'"
                                (click)="ageFilter.set('all')"
                                [class.bg-rose-500]="ageFilter() === 'all'" [class.text-white]="ageFilter() === 'all'"
                                [class.bg-rose-50]="ageFilter() !== 'all'" [class.text-rose-700]="ageFilter() !== 'all'"
                                class="min-h-10 rounded-xl px-2 py-1.5 text-[10px] font-black leading-tight transition-colors">
                            Todas · {{ ageCounts().all }}
                        </button>
                        <button type="button" [attr.aria-pressed]="ageFilter() === 'last15'"
                                (click)="ageFilter.set('last15')"
                                [class.bg-rose-500]="ageFilter() === 'last15'" [class.text-white]="ageFilter() === 'last15'"
                                [class.bg-rose-50]="ageFilter() !== 'last15'" [class.text-rose-700]="ageFilter() !== 'last15'"
                                class="min-h-10 rounded-xl px-2 py-1.5 text-[10px] font-black leading-tight transition-colors">
                            0–15d · {{ ageCounts().last15 }}
                        </button>
                        <button type="button" [attr.aria-pressed]="ageFilter() === 'days16to30'"
                                (click)="ageFilter.set('days16to30')"
                                [class.bg-rose-500]="ageFilter() === 'days16to30'" [class.text-white]="ageFilter() === 'days16to30'"
                                [class.bg-rose-50]="ageFilter() !== 'days16to30'" [class.text-rose-700]="ageFilter() !== 'days16to30'"
                                class="min-h-10 rounded-xl px-2 py-1.5 text-[10px] font-black leading-tight transition-colors">
                            16–30d · {{ ageCounts().days16to30 }}
                        </button>
                        <button type="button" [attr.aria-pressed]="ageFilter() === 'over30'"
                                (click)="ageFilter.set('over30')"
                                [class.bg-rose-500]="ageFilter() === 'over30'" [class.text-white]="ageFilter() === 'over30'"
                                [class.bg-rose-50]="ageFilter() !== 'over30'" [class.text-rose-700]="ageFilter() !== 'over30'"
                                class="min-h-10 rounded-xl px-2 py-1.5 text-[10px] font-black leading-tight transition-colors">
                            +30d · {{ ageCounts().over30 }}
                        </button>
                        <button type="button" [attr.aria-pressed]="ageFilter() === 'unknown'"
                                (click)="ageFilter.set('unknown')"
                                [class.bg-amber-500]="ageFilter() === 'unknown'" [class.text-white]="ageFilter() === 'unknown'"
                                [class.bg-amber-50]="ageFilter() !== 'unknown'" [class.text-amber-700]="ageFilter() !== 'unknown'"
                                class="min-h-10 rounded-xl px-2 py-1.5 text-[10px] font-black leading-tight transition-colors col-span-1 sm:col-span-2">
                            Sin fecha · {{ ageCounts().unknown }}
                        </button>
                    </div>

                    <div class="flex items-center justify-between mt-2.5 text-[11px] font-bold">
                        <button type="button" (click)="selectAllVisible()" class="text-pink-500 hover:underline">Seleccionar visibles</button>
                        <button type="button" (click)="clearSelection()" class="text-pink-400 hover:underline">Limpiar</button>
                    </div>
                </div>

                <div class="flex-1 overflow-y-auto p-2 max-h-[65vh]">
                    @if (loading()) {
                        <p class="text-center text-pink-400 font-semibold text-sm py-8">Cargando pendientes...</p>
                    } @else if (visibleCandidates().length === 0) {
                        <div class="text-center py-8 px-4">
                            <span class="icon-tile icon-tile-sm mx-auto mb-2" aria-hidden="true">
                                <app-icon name="inbox" [size]="18" />
                            </span>
                            <p class="text-pink-400 font-semibold text-sm">Nada por aquí</p>
                        </div>
                    }
                    @for (row of visibleCandidates(); track row.key) {
                        <label class="flex items-start gap-2 p-2.5 rounded-2xl cursor-pointer mb-1 transition-all"
                               [class.bg-pink-50]="selected().has(row.key)"
                               [class.border]="selected().has(row.key)"
                               [class.border-pink-200]="selected().has(row.key)"
                               [class.hover:bg-pink-50/40]="!selected().has(row.key)"
                               (mouseenter)="hoveredKey.set(row.key)"
                               (mouseleave)="hoveredKey.set(null)">
                            <input type="checkbox" [checked]="selected().has(row.key)"
                                   (change)="toggle(row.key)"
                                   class="mt-0.5 w-4 h-4 rounded-md text-pink-500 focus:ring-pink-300 cursor-pointer shrink-0">
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <p class="text-sm font-bold text-pink-900 truncate">{{ row.clientName }}</p>
                                    @if (row.kind === 'Tanda') {
                                        <span class="px-1.5 py-0.5 bg-fuchsia-100 text-fuchsia-700 text-[9px] font-black rounded-full uppercase">Tanda</span>
                                    }
                                    @if (row.consolidationId != null) {
                                        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-violet-100 text-violet-700 text-[9px] font-black rounded-full uppercase">
                                            <app-icon name="shopping-bag" [size]="10" />
                                            <span>Bolsa #{{ row.consolidationId }} · {{ row.orderCount }} pedidos</span>
                                        </span>
                                    }
                                    @if (row.kind === 'Order' && row.failedAttemptsCount > 0) {
                                        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-rose-100 text-rose-700 text-[9px] font-black rounded-full uppercase">
                                            <app-icon name="repeat" [size]="10" />
                                            <span>Reintento{{ row.failedAttemptsCount > 1 ? ' ×' + row.failedAttemptsCount : '' }}</span>
                                        </span>
                                    }
                                    @if (row.kind === 'Order' && !row.packagesConfirmed && (row.packageCount ?? 0) === 0) {
                                        <span class="px-1.5 py-0.5 bg-rose-100 text-rose-700 text-[9px] font-black rounded-full uppercase">Bolsas pendientes</span>
                                    } @else if (row.kind === 'Order') {
                                        <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full uppercase text-[9px] font-black"
                                              [class.bg-emerald-50]="(row.packageCount ?? 0) > 0"
                                              [class.text-emerald-700]="(row.packageCount ?? 0) > 0"
                                              [class.bg-purple-50]="(row.packageCount ?? 0) === 0"
                                              [class.text-purple-700]="(row.packageCount ?? 0) === 0">
                                            @if ((row.packageCount ?? 0) > 0) {
                                                <span>{{ (row.packageCount ?? 0) + ((row.packageCount ?? 0) === 1 ? ' bolsa' : ' bolsas') }}</span>
                                            } @else {
                                                <span>Sin bolsas</span>
                                                <app-icon name="check" [size]="10" />
                                            }
                                        </span>
                                    }
                                    @if (!row.hasCoords) {
                                        <span class="px-1.5 py-0.5 bg-amber-100 text-amber-700 text-[9px] font-black rounded-full uppercase">Sin dir</span>
                                    }
                                    @if (row.addressNeedsReview) {
                                        <span class="px-1.5 py-0.5 bg-violet-100 text-violet-700 text-[9px] font-black rounded-full uppercase" title="Confirma que el pin corresponda a la dirección alterna">Revisar pin</span>
                                    }
                                </div>
                                @if (row.address) {
                                    <p class="text-[10px] text-pink-400 flex items-center gap-1 min-w-0">
                                        <app-icon name="map-pin" [size]="11" class="shrink-0" />
                                        <span class="truncate">{{ row.address }}</span>
                                    </p>
                                }
                                @if (row.failedAttemptsCount > 0 && row.lastFailureReason) {
                                    <p class="text-[10px] font-semibold text-rose-500 flex items-center gap-1 min-w-0">
                                        <app-icon name="alert-triangle" [size]="11" class="shrink-0" />
                                        <span class="truncate">Intento anterior: {{ row.lastFailureReason }}</span>
                                    </p>
                                }
                                @if (row.createdAt) {
                                    <p class="text-[10px] font-semibold text-violet-600 flex items-center gap-1 min-w-0">
                                        <app-icon name="calendar" [size]="11" class="shrink-0" />
                                        <span class="truncate">{{ row.consolidationId ? 'Pedido más antiguo:' : 'Creado:' }} {{ row.createdAt | date:'d MMM yyyy' }} · {{ formatOrderAge(row) }}</span>
                                    </p>
                                } @else {
                                    <p class="text-[10px] font-semibold text-amber-600 flex items-center gap-1 min-w-0">
                                        <app-icon name="calendar" [size]="11" class="shrink-0" />
                                        <span class="truncate">{{ row.kind === 'Tanda' ? 'La tanda no tiene fecha de pedido' : 'Sin fecha de creación' }}</span>
                                    </p>
                                }
                                @if (row.consolidationId && row.owners?.length) {
                                    @for (owner of row.owners ?? []; track owner.ownerClientId) {
                                        <p class="text-[10px] font-bold text-violet-700 truncate">{{ owner.ownerName }} · {{ owner.total | currency:'MXN':'symbol-narrow':'1.2-2' }} (debe {{ owner.balanceDue | currency:'MXN':'symbol-narrow':'1.2-2' }})</p>
                                    }
                                    <p class="text-[10px] font-black text-rose-500">Total {{ row.total | currency:'MXN':'symbol-narrow':'1.2-2' }} · Deben {{ row.balanceDue | currency:'MXN':'symbol-narrow':'1.2-2' }}</p>
                                }
                            </div>
                            <div class="flex flex-col gap-1 shrink-0">
                                @if (row.clientId) {
                                    <button type="button" (click)="openAddressPicker(row, $event)"
                                            class="w-8 h-8 rounded-xl bg-pink-50 text-pink-500 hover:bg-pink-100 hover:text-pink-700 flex items-center justify-center transition-all"
                                            title="Editar ubicación e indicaciones"
                                            aria-label="Editar ubicación e indicaciones">
                                        <app-icon name="map-pin" [size]="14" />
                                    </button>
                                }
                                @if (row.kind === 'Order' && row.consolidationId == null) {
                                    <button type="button" (click)="openPackageAdder(row, $event)"
                                            class="px-1.5 h-7 rounded-lg bg-violet-50 text-violet-600 hover:bg-violet-100 text-[10px] font-black inline-flex items-center justify-center transition-all"
                                            [title]="(row.packageCount ?? 0) > 0 ? 'Agregar bolsas' : 'Crear bolsas'"
                                            [attr.aria-label]="(row.packageCount ?? 0) > 0 ? 'Agregar bolsas' : 'Crear bolsas'">
                                        @if ((row.packageCount ?? 0) > 0) {
                                            <span>+B</span>
                                        } @else {
                                            <app-icon name="shopping-bag" [size]="13" />
                                        }
                                    </button>
                                }
                            </div>
                        </label>

                        @if (addingPackagesFor()?.key === row.key) {
                            <div class="mx-2 mb-2 flex items-center gap-2 rounded-2xl border border-violet-100 bg-violet-50/70 p-2.5">
                                <span class="text-[11px] font-bold text-violet-800">Bolsas</span>
                                <button type="button" (click)="changePackagesToAdd(-1)" [disabled]="packagesToAdd() <= 1"
                                        class="h-8 w-8 rounded-lg bg-white text-violet-700 font-black inline-flex items-center justify-center disabled:opacity-40"
                                        aria-label="Restar bolsa">
                                    <app-icon name="minus" [size]="13" />
                                </button>
                                <span class="min-w-5 text-center text-sm font-black text-violet-900">{{ packagesToAdd() }}</span>
                                <button type="button" (click)="changePackagesToAdd(1)"
                                        class="h-8 w-8 rounded-lg bg-white text-violet-700 font-black inline-flex items-center justify-center"
                                        aria-label="Sumar bolsa">
                                    <app-icon name="plus" [size]="13" />
                                </button>
                                <button type="button" (click)="addPackagesToOrder(row)" [disabled]="generatingPackagesFor() === row.key"
                                        class="ml-auto rounded-xl bg-violet-600 px-3 py-1.5 text-[10px] font-black text-white disabled:opacity-50">
                                    {{ generatingPackagesFor() === row.key ? 'Guardando...' : 'Confirmar' }}
                                </button>
                                <button type="button" (click)="closePackageAdder()" class="text-violet-500 p-1 inline-flex items-center justify-center" title="Cancelar" aria-label="Cancelar">
                                    <app-icon name="x" [size]="14" />
                                </button>
                            </div>
                        }
                    }
                </div>
            </div>

            <!-- CENTER: MAPA -->
            <div class="lg:col-span-6 card-coquette overflow-hidden flex flex-col"
                 [class.hidden]="mobileView() !== 'map'" [class.lg:flex]="true">
                @if (mapsReady()) {
                    <!-- Barra: selección por zona -->
                    <div class="flex items-center gap-2 p-2.5 border-b border-pink-100/60 bg-pink-50/40">
                        <button type="button" (click)="toggleZoneSelect()"
                                [class.bg-pink-500]="zoneSelectMode()" [class.text-white]="zoneSelectMode()"
                                [class.bg-white]="!zoneSelectMode()" [class.text-pink-600]="!zoneSelectMode()"
                                class="inline-flex items-center gap-1.5 min-h-11 px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider border border-pink-200 shadow-sm active:scale-95 transition-all">
                            <app-icon name="pen-tool" [size]="14" />
                            <span>{{ zoneSelectMode() ? 'Dibujando…' : 'Seleccionar zona' }}</span>
                        </button>
                        @if (ghostCandidates().length > 0) {
                            <span class="text-[11px] font-bold text-pink-500">{{ ghostCandidates().length }} sin elegir en el mapa</span>
                        }
                        @if (hasZones()) {
                            <button type="button" (click)="clearZones()"
                                    class="ml-auto inline-flex items-center gap-1.5 min-h-11 px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider bg-white text-pink-600 border border-pink-200 shadow-sm active:scale-95 transition-all">
                                <app-icon name="broom" [size]="14" />
                                <span>Limpiar zona</span>
                            </button>
                        }
                    </div>
                    <div class="relative">
                        <google-map
                            height="70vh"
                            width="100%"
                            [center]="mapCenter()"
                            [zoom]="mapZoom()"
                            [options]="mapOptions"
                            (mapInitialized)="onMapReady($event)">

                            <!-- Candidatas SIN elegir (pines fantasma para encerrar) -->
                            @for (c of ghostCandidates(); track c.key) {
                                <map-marker
                                    [position]="{ lat: c.latitude!, lng: c.longitude! }"
                                    [options]="ghostMarkerOptions"
                                    (mapClick)="toggle(c.key)">
                                </map-marker>
                            }

                            <!-- Depot marker -->
                            @if (depotPosition(); as dp) {
                                <map-marker [position]="dp" [options]="depotMarkerOptions"></map-marker>
                            }

                            <!-- Locked stops (grayed pins) -->
                            @for (d of lockedStops(); track d.deliveryId) {
                                @if (d.latitude != null && d.longitude != null) {
                                    <map-marker
                                        [position]="{ lat: d.latitude, lng: d.longitude }"
                                        [options]="lockedMarkerOptionsFor(d)">
                                    </map-marker>
                                }
                            }

                            <!-- Preview stops (numbered pins) -->
                            @for (stop of preview()?.stops ?? []; track stop.consolidationId ?? (stop.kind + (stop.orderId ?? stop.tandaParticipantId))) {
                                @if (stop.latitude != null && stop.longitude != null) {
                                    <map-marker
                                        [position]="{ lat: stop.latitude, lng: stop.longitude }"
                                        [options]="markerOptionsFor(stop)"
                                        (mapClick)="onMarkerClick(stop)"
                                        (mapMouseover)="hoveredKey.set(keyOf(stop))"
                                        (mapMouseout)="hoveredKey.set(null)">
                                    </map-marker>
                                }
                            }

                            <!-- Polyline -->
                            @if (polylinePath().length > 0) {
                                <map-polyline [path]="polylinePath()" [options]="polylineOptions"></map-polyline>
                            }
                        </google-map>

                        <!-- Lazo a mano alzada para touch: rodear pines con el dedo -->
                        @if (zoneSelectMode() && isTouchDevice) {
                            <div class="lasso-layer"
                                 (pointerdown)="lassoStart($event)"
                                 (pointermove)="lassoMove($event)"
                                 (pointerup)="lassoEnd($event)"
                                 (pointercancel)="lassoCancel()">
                                <svg class="lasso-svg"><path [attr.d]="lassoPathD()"></path></svg>
                                <div class="lasso-hint inline-flex items-center gap-1.5">
                                    <app-icon name="pen-tool" [size]="13" />
                                    <span>Rodea con el dedo a las clientas</span>
                                </div>
                            </div>
                        }
                    </div>
                    @if (preview()?.optimizerSource === 'ors-vroom') {
                        <p class="border-t border-pink-50 bg-white px-3 py-2 text-center text-[9px] leading-relaxed text-pink-400 sm:text-[10px]">
                            &copy; openrouteservice.org by HeiGIT | Map data &copy; OpenStreetMap contributors
                        </p>
                    }
                } @else {
                    <div class="flex-1 flex items-center justify-center min-h-[70vh]">
                        <p class="text-pink-400 font-semibold">Cargando mapa...</p>
                    </div>
                }
            </div>

            <!-- RIGHT: RUTA OPTIMIZADA EN VIVO + SEGUNDO BARRIDO POR COLONIA -->
            <div class="lg:col-span-3 card-coquette overflow-hidden flex flex-col"
                 [class.hidden]="mobileView() !== 'route'" [class.lg:flex]="true">
                <div class="p-4 border-b border-pink-50 flex items-center justify-between">
                    <div class="min-w-0">
                        <h2 class="text-base font-black text-pink-900">Ruta óptima</h2>
                        <p class="text-[10px] text-pink-400">
                            @if (loadingPreview()) { Calculando... }
                            @else if ((preview()?.stops?.length ?? 0) === 0 && lockedStops().length === 0) { Selecciona para previsualizar }
                            @else if (secondSweepAudit()) { Orden revisado por colonia }
                            @else { Orden calculado automático }
                        </p>
                    </div>
                    @if (loadingPreview()) {
                        <div class="w-5 h-5 border-4 border-pink-100 border-t-pink-500 rounded-full animate-spin shrink-0"></div>
                    }
                </div>

                @if ((preview()?.stops?.length ?? 0) > 0 && !loadingPreview()) {
                    <div class="border-b border-violet-100 bg-violet-50/70 p-3">
                        @if (secondSweepAudit(); as audit) {
                            <p class="text-[11px] font-black text-violet-900">Segundo barrido aplicado</p>
                            <p class="mt-0.5 text-[10px] leading-relaxed text-violet-700">
                                Colonias agrupadas: {{ audit.localities.join(', ') }}.
                                Distancia geográfica estimada: {{ formatDistance(audit.distanceBeforeMeters) }} → {{ formatDistance(audit.distanceAfterMeters) }}.
                            </p>
                            @if (unclassifiedStops() > 0) {
                                <p class="mt-1 text-[10px] font-bold text-amber-700">{{ unclassifiedStops() }} paradas sin colonia identificada; confirma esas direcciones en el mapa.</p>
                            }
                            <button type="button" (click)="restoreOriginalSweepOrder()"
                                    class="mt-2 min-h-10 rounded-xl border border-violet-200 bg-white px-3 py-2 text-[10px] font-black text-violet-700 active:scale-[.98]">
                                Deshacer segundo barrido
                            </button>
                        } @else if (repeatedLocalities().length > 0) {
                            <p class="text-[11px] font-black text-violet-900">Revisión por colonia</p>
                            <p class="mt-0.5 text-[10px] leading-relaxed text-violet-700">
                                {{ repeatedLocalities().length }} colonias reaparecen separadas en la ruta: {{ repeatedLocalities().join(', ') }}.
                            </p>
                            @if (unclassifiedStops() > 0) {
                                <p class="mt-1 text-[10px] font-bold text-amber-700">{{ unclassifiedStops() }} paradas no se asociaron con una colonia conocida; revisa sus pines.</p>
                            }
                            <button type="button" (click)="runSecondSweep()"
                                    class="inline-flex items-center justify-center gap-1.5 mt-2 min-h-11 w-full rounded-xl bg-violet-500 px-3 py-2 text-[11px] font-black text-white shadow-sm active:scale-[.98]">
                                <app-icon name="sparkles" [size]="14" />
                                <span>Agrupar y revisar paradas</span>
                            </button>
                        } @else {
                            @if (unclassifiedStops() > 0) {
                                <p class="text-[10px] font-bold leading-relaxed text-amber-700">
                                    {{ unclassifiedStops() }} paradas no se asociaron con una colonia conocida. Revisa sus direcciones y pines antes de guardar.
                                </p>
                            } @else {
                                <p class="text-[10px] font-bold leading-relaxed text-violet-700 flex items-start gap-1.5">
                                    <app-icon name="sparkles" [size]="13" class="shrink-0 mt-0.5" />
                                    <span>Segundo barrido: las colonias conocidas ya están consecutivas.</span>
                                </p>
                            }
                        }
                    </div>
                }

                <div class="flex-1 overflow-y-auto p-2 max-h-[65vh]">

                    <!-- Locked stops (already delivered/failed) -->
                    @for (d of lockedStops(); track d.deliveryId) {
                        <div class="flex items-center gap-2 p-2 rounded-2xl mb-1 opacity-55">
                            <div class="w-8 h-8 rounded-xl bg-slate-300 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-sm">
                                {{ d.sortOrder }}
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <p class="text-xs font-bold text-slate-600 truncate">{{ d.clientName }}</p>
                                    <span class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-slate-100 text-slate-500 text-[9px] font-black rounded-full uppercase">
                                        <app-icon name="lock" [size]="10" />
                                        <span>{{ d.status }}</span>
                                    </span>
                                </div>
                                @if (d.clientAddress) {
                                    <p class="text-[10px] text-slate-400 flex items-center gap-1 min-w-0">
                                        <app-icon name="map-pin" [size]="11" class="shrink-0" />
                                        <span class="truncate">{{ d.clientAddress }}</span>
                                    </p>
                                }
                            </div>
                        </div>
                    }

                    <!-- Divider if there are locked stops -->
                    @if (lockedStops().length > 0 && (preview()?.stops?.length ?? 0) > 0) {
                        <div class="flex items-center gap-2 my-2 px-2">
                            <div class="flex-1 h-px bg-pink-100"></div>
                            <span class="text-[9px] font-black text-pink-300 uppercase tracking-widest">Pendientes</span>
                            <div class="flex-1 h-px bg-pink-100"></div>
                        </div>
                    }

                    <!-- Preview stops -->
                    @if ((preview()?.stops?.length ?? 0) === 0 && !loadingPreview() && lockedStops().length === 0) {
                        <div class="text-center py-10 px-4">
                            <span class="icon-tile icon-tile-sm mx-auto mb-2" aria-hidden="true">
                                <app-icon name="route" [size]="18" />
                            </span>
                            <p class="text-pink-400 font-semibold text-xs">La ruta aparecerá aquí en vivo.</p>
                        </div>
                    }
                    @for (stop of preview()?.stops ?? []; track stop.consolidationId ?? (stop.kind + (stop.orderId ?? stop.tandaParticipantId))) {
                        <div class="flex items-center gap-2 p-2 rounded-2xl mb-1 hover:bg-pink-50/40 transition-all cursor-pointer"
                             [class.bg-pink-50]="hoveredKey() === keyOf(stop)"
                             (mouseenter)="hoveredKey.set(keyOf(stop))"
                             (mouseleave)="hoveredKey.set(null)"
                             (click)="focusOnStop(stop)">
                            <div class="w-8 h-8 rounded-xl bg-pink-500 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-sm"
                                 [class.bg-rose-600]="hoveredKey() === keyOf(stop)"
                                 [class.scale-110]="hoveredKey() === keyOf(stop)">
                                {{ lockedStops().length + stop.sortOrder }}
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <p class="text-xs font-bold text-pink-900 truncate">{{ stop.clientName }}</p>
                                    @if (stop.kind === 'Tanda') {
                                        <span class="px-1.5 py-0.5 bg-fuchsia-100 text-fuchsia-700 text-[9px] font-black rounded-full uppercase">Tanda</span>
                                    }
                                    @if (stop.consolidationId != null) {
                                        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-violet-100 text-violet-700 text-[9px] font-black rounded-full uppercase">
                                            <app-icon name="shopping-bag" [size]="10" />
                                            <span>{{ stop.consolidationOrderIds?.length ?? 0 }} pedidos · 1 parada</span>
                                        </span>
                                    }
                                    @if (!stop.hasCoords) {
                                        <span class="px-1.5 py-0.5 bg-amber-100 text-amber-700 text-[9px] font-black rounded-full uppercase">Sin coords</span>
                                    }
                                </div>
                                @if (stop.clientAddress) {
                                    <p class="text-[10px] text-pink-400 flex items-center gap-1 min-w-0">
                                        <app-icon name="map-pin" [size]="11" class="shrink-0" />
                                        <span class="truncate">{{ stop.clientAddress }}</span>
                                    </p>
                                }
                                @if (stop.consolidationId && stop.consolidationOwners?.length) {
                                    @for (owner of stop.consolidationOwners ?? []; track owner.ownerClientId) {
                                        <p class="text-[10px] font-bold text-violet-700 truncate">{{ owner.ownerName }} · {{ owner.total | currency:'MXN':'symbol-narrow':'1.2-2' }} (debe {{ owner.balanceDue | currency:'MXN':'symbol-narrow':'1.2-2' }})</p>
                                    }
                                }
                            </div>
                            @if (stop.kind !== 'Tanda' && stop.total > 0) {
                                <span class="text-[10px] font-black text-pink-500 shrink-0">{{ stop.total | currency:'MXN':'symbol-narrow':'1.0-0' }}</span>
                            }
                        </div>
                    }
                </div>

                @if ((preview()?.skipped?.length ?? 0) > 0) {
                    <div class="border-t border-amber-100 p-3 bg-amber-50/50">
                        <p class="text-[10px] font-black text-amber-700 uppercase tracking-widest mb-1">
                            {{ preview()?.skipped?.length }} {{ preview()?.skipped?.length === 1 ? 'rechazada' : 'rechazadas' }}
                        </p>
                        @for (s of preview()?.skipped ?? []; track s.id) {
                            <p class="text-[10px] text-amber-600">· {{ s.name }} ({{ s.reason }})</p>
                        }
                    </div>
                }
            </div>
        </div>
    </div>

    @if (pickingAddressFor(); as row) {
        <app-address-editor-v2
            [clientName]="row.clientName"
            [initialAddress]="row.clientAddress ?? ''"
            [initialLat]="row.latitude"
            [initialLng]="row.longitude"
            [initialInstructions]="row.deliveryInstructions ?? ''"
            (confirm)="onAddressConfirmed($event)"
            (cancel)="pickingAddressFor.set(null)">
        </app-address-editor-v2>
    }

    <!-- Puerta de bolsas: aparece si el backend detecta pedidos sin bolsas capturadas -->
    @if (bagsGate(); as gate) {
        <div class="fixed inset-0 z-[60] bg-pink-950/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" (click)="cancelBagsGate()">
            <div class="bg-white w-full sm:max-w-lg sm:rounded-3xl rounded-t-3xl shadow-2xl border border-pink-100 max-h-[85vh] flex flex-col" (click)="$event.stopPropagation()">
                <div class="p-5 border-b border-pink-100">
                    <h3 class="text-lg font-black text-pink-900 flex items-center gap-2.5">
                        <span class="icon-tile icon-tile-sm" aria-hidden="true">
                            <app-icon name="shopping-bag" [size]="17" />
                        </span>
                        <span>Faltan bolsas</span>
                    </h3>
                    <p class="text-sm text-pink-500 mt-1.5">Antes de mandar a ruta, dime cuántas bolsas lleva cada pedido. Si no lleva bolsas, toca <b>Sin bolsas</b>.</p>
                </div>
                <div class="p-5 overflow-y-auto space-y-3 grow">
                    @for (o of gate; track o.id) {
                        <div class="bg-pink-50/50 rounded-2xl p-3 border border-pink-100">
                            <div class="flex items-center justify-between mb-2">
                                <span class="font-bold text-pink-900 text-sm">#{{ o.id }} · {{ o.clientName }}</span>
                                @if (o.count === null) {
                                    <span class="text-[10px] text-rose-600 font-bold bg-rose-50 px-2.5 py-0.5 rounded-full">Falta</span>
                                } @else if (o.count === 0) {
                                    <span class="text-[10px] text-purple-700 font-bold bg-purple-50 px-2.5 py-0.5 rounded-full">Sin bolsas</span>
                                } @else {
                                    <span class="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2.5 py-0.5 rounded-full">
                                        <span>{{ o.count }}</span>
                                        <app-icon name="check" [size]="11" />
                                    </span>
                                }
                            </div>
                            <div class="flex flex-wrap gap-1.5 items-center">
                                @for (n of [1,2,3,4,5]; track n) {
                                    <button type="button" class="w-11 h-11 rounded-xl font-black text-sm transition-all active:scale-90"
                                        [class]="o.count === n ? 'bg-pink-500 text-white shadow' : 'bg-white text-pink-500 border border-pink-100 hover:bg-pink-100'"
                                        (click)="setGateBags(o.id, n)">{{ n }}</button>
                                }
                                <button type="button" class="w-11 h-11 rounded-xl font-black text-base inline-flex items-center justify-center transition-all active:scale-90"
                                    [class]="(o.count ?? 0) > 5 ? 'bg-pink-500 text-white shadow' : 'bg-white text-pink-500 border border-pink-100 hover:bg-pink-100'"
                                    (click)="bumpGateBags(o.id)"
                                    aria-label="Más bolsas">
                                    <app-icon name="plus" [size]="16" />
                                </button>
                                <button type="button" class="px-3.5 h-11 rounded-xl font-bold text-xs transition-all active:scale-90"
                                    [class]="o.count === 0 ? 'bg-purple-500 text-white shadow' : 'bg-white text-purple-500 border border-purple-100 hover:bg-purple-50'"
                                    (click)="setGateBags(o.id, 0)">Sin bolsas</button>
                            </div>
                        </div>
                    }
                </div>
                <div class="p-5 border-t border-pink-100 space-y-2">
                    <button type="button" class="inline-flex items-center justify-center gap-2 min-h-12 w-full rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 text-white py-3 font-black text-sm shadow-lg disabled:opacity-50"
                        [disabled]="!allGateResolved() || savingGate()"
                        (click)="confirmGateAndSave()">
                        @if (savingGate()) {
                            <span>Guardando...</span>
                        } @else {
                            <app-icon name="check-circle" [size]="16" />
                            <span>Confirmar bolsas y mandar a ruta</span>
                        }
                    </button>
                    <div class="flex gap-2">
                        <button type="button" class="flex-1 min-h-11 py-2.5 rounded-xl text-xs font-bold text-purple-600 bg-purple-50 hover:bg-purple-100 transition-all" (click)="allGateNoBags()">Todas van sin bolsas</button>
                        <button type="button" class="flex-1 min-h-11 py-2.5 rounded-xl text-xs font-bold text-pink-500 bg-pink-50 hover:bg-pink-100 transition-all" (click)="cancelBagsGate()">Cancelar</button>
                    </div>
                </div>
            </div>
        </div>
    }
    `,
    styles: [`
        :host { font-family: var(--font-body, 'Quicksand', sans-serif); }
        .lasso-layer { position:absolute; inset:0; z-index:30; touch-action:none; cursor:crosshair; }
        .lasso-svg { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }
        .lasso-svg path { fill: rgba(236,72,153,0.12); stroke:#ec4899; stroke-width:2.5; stroke-linejoin:round; stroke-linecap:round; }
        .lasso-hint { position:absolute; top:8px; left:50%; transform:translateX(-50%); max-width:calc(100% - 1rem); background:rgba(236,72,153,0.92); color:#fff; font-size:11px; font-weight:800; letter-spacing:.02em; padding:6px 12px; border-radius:999px; pointer-events:none; box-shadow:0 4px 12px rgba(236,72,153,.35); white-space:normal; overflow-wrap:anywhere; text-align:center; }
    `]
})
export class RouteBuilderComponent implements OnInit, OnDestroy {
    private api = inject(ApiService);
    private coloniaService = inject(ColoniaService);
    private toast = inject(ToastService);
    private router = inject(Router);
    private route = inject(ActivatedRoute);
    private optimizerPreference = inject(RouteOptimizerPreferenceService);
    private readonly ageReferenceTime = Date.now();
    private originalPreviewBeforeSweep: PreviewRouteResponse | null = null;

    @ViewChild(GoogleMap) googleMap?: GoogleMap;

    // ── Edit mode state ──
    editRouteId = signal<number | null>(null);
    isEditMode = computed(() => this.editRouteId() !== null);
    lockedStops = signal<RouteDeliveryDto[]>([]);
    loadingRoute = signal(false);

    routeName = '';
    pendingOrders = signal<OrderSummaryDto[]>([]);
    consolidations = signal<OrderConsolidationDto[]>([]);
    availableTandas = signal<AvailableTandaDto[]>([]);
    loading = signal(true);

    selected = signal<Set<StopKey>>(new Set());
    hoveredKey = signal<string | null>(null);
    searchTerm = '';
    searchSignal = signal('');
    filterMode = signal<CandidateFilter>('all');
    ageFilter = signal<OrderAgeFilter>('all');
    mobileView = signal<MobileView>('list');

    preview = signal<PreviewRouteResponse | null>(null);
    loadingPreview = signal(false);
    secondSweepAudit = signal<SecondSweepAudit | null>(null);
    saving = signal(false);
    useRoadOptimizer = this.optimizerPreference.useRoadOptimizer;
    geocodingNow = signal(false);
    pickingAddressFor = signal<CandidateRow | null>(null);
    addingPackagesFor = signal<CandidateRow | null>(null);
    packagesToAdd = signal(1);
    generatingPackagesFor = signal<StopKey | null>(null);

    // Puerta de bolsas
    bagsGate = signal<{ id: number; clientName: string; count: number | null }[] | null>(null);
    savingGate = signal(false);
    allGateResolved = computed(() => {
        const g = this.bagsGate();
        return !!g && g.length > 0 && g.every(o => o.count !== null);
    });

    mapsReady = signal(typeof google !== 'undefined' && !!google?.maps);
    mapCenter = signal<google.maps.LatLngLiteral>({ lat: 27.4861, lng: -99.5069 });
    mapZoom = signal(12);

    mapOptions: google.maps.MapOptions = {
        disableDefaultUI: false,
        zoomControl: true,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: true,
        clickableIcons: false,
        gestureHandling: 'greedy'
    };

    readonly isTouchDevice = typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0);

    depotMarkerOptions: google.maps.MarkerOptions = {
        icon: {
            path: 'M 0,-11 L 10,-2 L 7,-2 L 7,9 L -7,9 L -7,-2 L -10,-2 Z',
            scale: 1.35,
            fillColor: '#8b5cf6',
            fillOpacity: 1,
            strokeWeight: 2,
            strokeColor: '#ffffff'
        } as any,
        label: { text: 'B', color: '#ffffff', fontWeight: '900', fontSize: '10px' } as any,
        title: 'Punto Base',
        zIndex: 9999
    };

    polylineOptions: google.maps.PolylineOptions = {
        strokeColor: '#ec4899',
        strokeOpacity: 0.85,
        strokeWeight: 4,
        clickable: false
    };

    polylinePath = signal<google.maps.LatLngLiteral[]>([]);
    depotPosition = signal<google.maps.LatLngLiteral | null>(null);

    // ── Selección por zona en el mapa ──
    zoneSelectMode = signal(false);
    hasZones = signal(false);
    private mapInstance?: google.maps.Map;
    private drawingManager?: google.maps.drawing.DrawingManager;
    private zoneOverlays: google.maps.MVCObject[] = [];
    private zoneSelectedKeys = new Set<StopKey>();

    // ── Lazo a mano alzada (touch) ──
    lassoPathD = signal('');
    private lassoActive = false;
    private lassoPoints: { x: number; y: number }[] = [];
    private projectionOverlay?: google.maps.OverlayView;

    private _ghostMarkerOptions?: google.maps.MarkerOptions;
    get ghostMarkerOptions(): google.maps.MarkerOptions {
        return this._ghostMarkerOptions ??= {
            icon: {
                path: google.maps.SymbolPath.CIRCLE,
                scale: 7,
                fillColor: '#c084fc',
                fillOpacity: 0.55,
                strokeWeight: 1.5,
                strokeColor: '#a855f7'
            } as any,
            zIndex: 50,
            clickable: true
        };
    }

    private previewTrigger$ = new Subject<void>();
    private previewRequestSubscription?: Subscription;
    private previewTriggerSubscription?: Subscription;
    private mapsPollTimer?: ReturnType<typeof setInterval>;

    candidates = computed<CandidateRow[]>(() => {
        const lockedOrderIds = new Set(
            this.lockedStops()
                .map(delivery => delivery.orderId)
                .filter((orderId): orderId is number => orderId != null)
        );
        const pendingById = new Map<number, OrderSummaryDto>(
            this.pendingOrders()
                .filter(order => !lockedOrderIds.has(order.id))
                .map(order => [order.id, order] as const)
        );
        const groupedOrderIds = new Set<number>();
        const consolidatedRows: CandidateRow[] = [];
        const currentRouteId = this.editRouteId();

        for (const consolidation of this.consolidations()) {
            const memberIds = consolidation.orders.map(member => member.orderId);
            memberIds.forEach(id => groupedOrderIds.add(id));
            const members = memberIds
                .map(id => pendingById.get(id))
                .filter((order): order is OrderSummaryDto => order !== undefined);
            const missingMembers = consolidation.orders.filter(member => !pendingById.has(member.orderId));
            const missingMembersAreClosedOnCurrentRoute = currentRouteId != null
                && missingMembers.length > 0
                && missingMembers.every(member => member.order.deliveryRouteId === currentRouteId
                    && (member.order.status === 'Delivered'
                        || member.order.status === 'NotDelivered'
                        || member.order.status === 'Canceled'));
            if ((missingMembers.length > 0 && !missingMembersAreClosedOnCurrentRoute)
                || members.length === 0
                || (members.length < 2 && currentRouteId == null)) continue;

            const primary = consolidation.orders.find(member => member.orderId === consolidation.primaryOrderId)?.order
                ?? members[0];
            const oldestDate = this.getOldestOrderDate(members);
            const memberFailedCount = members.reduce((max, o) => Math.max(max, o.failedAttemptsCount ?? (o.status === 'NotDelivered' ? 1 : 0)), 0);
            const memberFailureReason = members.map(o => o.lastFailureReason ?? o.failureReason).find(Boolean) ?? null;

            consolidatedRows.push({
                key: `bag:${consolidation.id}`,
                kind: 'Order' as const,
                rawId: primary.id,
                createdAt: oldestDate,
                ageDays: this.getAgeDays(oldestDate),
                clientId: consolidation.primaryClientId,
                clientName: `Bolsa #${consolidation.id} · ${consolidation.primaryClientName}`,
                phone: primary.clientPhone,
                address: consolidation.primaryAddress,
                clientAddress: consolidation.primaryAddress,
                latitude: consolidation.primaryLatitude ?? primary.clientLatitude ?? null,
                longitude: consolidation.primaryLongitude ?? primary.clientLongitude ?? null,
                deliveryInstructions: consolidation.deliveryInstructions ?? undefined,
                hasCoords: (consolidation.primaryLatitude ?? primary.clientLatitude) != null
                    && (consolidation.primaryLongitude ?? primary.clientLongitude) != null,
                packagesConfirmed: members.every(o => o.packagesConfirmed === true || (o.packageCount ?? 0) > 0),
                packageCount: members.reduce((sum, o) => sum + (o.packageCount ?? 0), 0),
                consolidationId: consolidation.id,
                orderIds: members.map(member => member.id),
                orderCount: members.length,
                total: consolidation.total,
                balanceDue: consolidation.balanceDue,
                owners: this.summarizeOwners(consolidation),
                isTandaPending: false,
                failedAttemptsCount: memberFailedCount,
                lastFailureReason: memberFailureReason
            });
        }

        const orderRows: CandidateRow[] = [...pendingById.values()]
            .filter(order => !groupedOrderIds.has(order.id))
            .map(order => ({
                key: `order:${order.id}`,
                kind: 'Order' as const,
                rawId: order.id,
                createdAt: order.createdAt,
                ageDays: this.getAgeDays(order.createdAt),
                clientId: order.clientId,
                clientName: order.clientName,
                phone: order.clientPhone,
                address: getEffectiveDeliveryAddress(order.clientAddress, order.alternativeAddress),
                clientAddress: order.clientAddress,
                addressNeedsReview: this.hasDifferentAlternativeAddress(order),
                latitude: order.clientLatitude,
                longitude: order.clientLongitude,
                deliveryInstructions: order.deliveryInstructions,
                hasCoords: this.orderHasCoords(order),
                packagesConfirmed: order.packagesConfirmed === true || (order.packageCount ?? 0) > 0,
                packageCount: order.packageCount ?? 0,
                orderIds: [order.id],
                orderCount: 1,
                total: order.total,
                balanceDue: order.balanceDue,
                isTandaPending: false,
                failedAttemptsCount: order.failedAttemptsCount ?? (order.status === 'NotDelivered' ? 1 : 0),
                lastFailureReason: order.lastFailureReason ?? order.failureReason ?? null
            }));

        const tandaRows: CandidateRow[] = this.availableTandas().map(t => ({
            key: `tanda:${t.tandaParticipantId}`,
            kind: 'Tanda' as const,
            rawId: t.tandaParticipantId,
            createdAt: null,
            ageDays: null,
            clientId: t.clientId,
            clientName: t.clientName,
            phone: t.clientPhone,
            address: t.clientAddress,
            clientAddress: t.clientAddress,
            latitude: t.clientLatitude,
            longitude: t.clientLongitude,
            deliveryInstructions: t.deliveryInstructions,
            hasCoords: t.clientLatitude != null && t.clientLongitude != null,
            isTandaPending: true,
            tandaName: t.tandaName,
            tandaWeek: t.week,
            failedAttemptsCount: 0,
            lastFailureReason: null
        }));

        return [...orderRows, ...consolidatedRows, ...tandaRows];
    });

    visibleCandidates = computed(() => {
        const term = this.searchSignal().trim().toLowerCase();
        const mode = this.filterMode();
        const ageFilter = this.ageFilter();
        return this.candidates().filter(c => {
            if (mode === 'selected' && !this.selected().has(c.key)) return false;
            if (mode === 'failed' && c.failedAttemptsCount === 0) return false;
            if (mode === 'no-packages' && (c.kind !== 'Order' || c.packagesConfirmed || (c.packageCount ?? 0) > 0)) return false;
            if (mode === 'no-coords' && c.hasCoords) return false;
            if (mode === 'tandas' && c.kind !== 'Tanda') return false;
            if (!this.matchesAgeFilter(c, ageFilter)) return false;
            if (term) {
                const searchable = [
                    c.clientName,
                    c.phone,
                    c.address,
                    c.lastFailureReason,
                    String(c.rawId),
                    ...(c.owners ?? []).map(o => o.ownerName)
                ].filter((v): v is string => !!v).join(' ').toLowerCase();
                if (!searchable.includes(term)) return false;
            }
            return true;
        });
    });

    failedCount = computed(() => this.candidates().filter(c => c.failedAttemptsCount > 0).length);
    noCoordsCount = computed(() => this.candidates().filter(c => !c.hasCoords).length);
    tandasCount = computed(() => this.candidates().filter(c => c.kind === 'Tanda').length);
    noPackagesCount = computed(() => this.candidates().filter(c => c.kind === 'Order' && !c.packagesConfirmed && (c.packageCount ?? 0) === 0).length);

    ageCounts = computed(() => {
        const rows = this.candidates();
        return {
            all: rows.length,
            last15: rows.filter(row => this.matchesAgeFilter(row, 'last15')).length,
            days16to30: rows.filter(row => this.matchesAgeFilter(row, 'days16to30')).length,
            over30: rows.filter(row => this.matchesAgeFilter(row, 'over30')).length,
            unknown: rows.filter(row => this.matchesAgeFilter(row, 'unknown')).length
        };
    });

    repeatedLocalities = computed(() => getRepeatedLocalities(
        this.preview()?.stops ?? [],
        stop => this.getKnownLocality(stop)
    ));
    unclassifiedStops = computed(() => (this.preview()?.stops ?? [])
        .filter(stop => this.getKnownLocality(stop) == null).length);

    selectedRows = computed(() => {
        const sel = this.selected();
        return this.candidates().filter(c => sel.has(c.key));
    });

    selectedAddressReview = computed(() => this.selectedRows().filter(row => row.addressNeedsReview));
    selectedWithoutCoords = computed(() => this.selectedRows().filter(r => !r.hasCoords));

    ghostCandidates = computed(() => {
        const sel = this.selected();
        return this.candidates().filter(c =>
            !sel.has(c.key) && c.latitude != null && c.longitude != null);
    });

    canSave = computed(() =>
        this.selected().size > 0
        && this.selectedWithoutCoords().length === 0
        && !this.saving()
        && !this.loadingPreview()
        && (this.preview()?.stops?.length ?? 0) > 0
    );

    optimizerLabel = computed(() => {
        if (this.secondSweepAudit()) return 'Segundo barrido · línea recta';
        const src = this.preview()?.optimizerSource;
        if (!src) return '—';
        if (src === 'distance-matrix+2opt' || src === 'haversine+2opt' || src === 'elite-haversine+2opt') return 'Local · línea recta';
        if (src === 'google-routes-v2') return 'Google · calles reales';
        if (src === 'ors-vroom') return 'ORS · calles reales';
        if (src === 'haversine-fallback') return 'Respaldo local';
        if (src === 'no-coords') return 'Sin coords';
        return src;
    });

    isApproxOptimizer = computed(() => {
        if (this.secondSweepAudit()) return true;
        const src = this.preview()?.optimizerSource;
        return src === 'haversine+2opt' || src === 'elite-haversine+2opt' || src === 'haversine-fallback';
    });

    toggleRoadOptimizer(): void {
        const enabled = !this.useRoadOptimizer();
        this.optimizerPreference.setUseRoadOptimizer(enabled);
        if (this.selected().size > 0) this.refreshPreview();
    }

    constructor() {
        effect(() => {
            const _ = this.selected().size;
            this.previewTrigger$.next();
        }, { allowSignalWrites: true });

        this.previewTriggerSubscription = this.previewTrigger$
            .pipe(debounceTime(500))
            .subscribe(() => this.refreshPreview());

        effect(() => {
            const p = this.preview();
            if (!p) {
                this.polylinePath.set([]);
                return;
            }
            if (p.depotLatitude != null && p.depotLongitude != null && !this.depotPosition()) {
                this.depotPosition.set({ lat: p.depotLatitude, lng: p.depotLongitude });
            }
            if (p.polylineEncoded) {
                this.polylinePath.set(this.decodePolyline(p.polylineEncoded));
            } else {
                this.polylinePath.set(this.buildApproxPolyline(p.stops));
            }
            this.fitMapBounds();
        }, { allowSignalWrites: true });
    }

    ngOnDestroy(): void {
        this.previewTriggerSubscription?.unsubscribe();
        this.previewRequestSubscription?.unsubscribe();
        if (this.mapsPollTimer != null) clearInterval(this.mapsPollTimer);
    }

    ngOnInit(): void {
        const idParam = this.route.snapshot.paramMap.get('id');
        if (idParam) {
            const routeId = parseInt(idParam, 10);
            if (!isNaN(routeId)) {
                this.editRouteId.set(routeId);
                this.loadExistingRoute(routeId);
            }
        }
        this.loadCandidates();
        this.waitForMaps();
        this.requestDeviceLocation();
    }

    private requestDeviceLocation(): void {
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                this.depotPosition.set(loc);
                this.mapCenter.set(loc);
                if (this.selected().size > 0) this.previewTrigger$.next();
            },
            () => { /* denied or unavailable — keep business depot */ },
            { timeout: 8000, maximumAge: 300000 }
        );
    }

    private loadExistingRoute(routeId: number): void {
        this.loadingRoute.set(true);
        this.api.getRoute(routeId).subscribe({
            next: (route: RouteDto) => {
                this.loadingRoute.set(false);
                const locked = route.deliveries.filter(d =>
                    d.status === 'Delivered' || d.status === 'NotDelivered'
                ).sort((a, b) => a.sortOrder - b.sortOrder);
                this.lockedStops.set(locked);

                const preSelected = new Set<StopKey>();
                for (const d of route.deliveries) {
                    if (d.status === 'Delivered' || d.status === 'NotDelivered') continue;
                    if (d.kind === 'Tanda' && d.tandaParticipantId) {
                        preSelected.add(`tanda:${d.tandaParticipantId}`);
                    } else if (d.consolidationId != null) {
                        preSelected.add(`bag:${d.consolidationId}`);
                    } else if (d.orderId != null) {
                        preSelected.add(`order:${d.orderId}`);
                    }
                }
                this.selected.set(preSelected);
            },
            error: () => {
                this.loadingRoute.set(false);
                this.toast.error('No se pudo cargar la ruta para editar');
                this.router.navigate(['/admin/routes']);
            }
        });
    }

    private waitForMaps(): void {
        if (typeof google !== 'undefined' && google?.maps) {
            this.mapsReady.set(true);
            return;
        }
        this.mapsPollTimer = setInterval(() => {
            if (typeof google !== 'undefined' && google?.maps) {
                this.mapsReady.set(true);
                if (this.mapsPollTimer != null) clearInterval(this.mapsPollTimer);
            }
        }, 200);
    }

    private fitMapBounds(): void {
        if (!this.mapsReady() || !this.googleMap?.googleMap) return;
        const stops = this.preview()?.stops ?? [];
        const points: google.maps.LatLngLiteral[] = [];
        const depot = this.depotPosition();
        if (depot) points.push(depot);
        for (const s of stops) {
            if (s.latitude != null && s.longitude != null) points.push({ lat: s.latitude, lng: s.longitude });
        }
        for (const d of this.lockedStops()) {
            if (d.latitude != null && d.longitude != null) points.push({ lat: d.latitude, lng: d.longitude });
        }
        if (points.length === 0) return;
        try {
            const bounds = new google.maps.LatLngBounds();
            for (const p of points) bounds.extend(p);
            this.googleMap.googleMap.fitBounds(bounds, 60);
        } catch { /* ignore */ }
    }

    keyOf(stop: PreviewStopDto): string {
        if (stop.kind === 'Tanda') return `tanda:${stop.tandaParticipantId}`;
        return stop.consolidationId != null ? `bag:${stop.consolidationId}` : `order:${stop.orderId}`;
    }

    markerOptionsFor(stop: PreviewStopDto): google.maps.MarkerOptions {
        const isHovered = this.hoveredKey() === this.keyOf(stop);
        return {
            label: {
                text: String(this.lockedStops().length + stop.sortOrder),
                color: 'white',
                fontWeight: '900',
                fontSize: '13px'
            } as any,
            icon: {
                path: google.maps.SymbolPath.CIRCLE,
                scale: isHovered ? 18 : 14,
                fillColor: stop.kind === 'Tanda' ? '#d946ef' : '#ec4899',
                fillOpacity: 1,
                strokeWeight: 2,
                strokeColor: '#fff'
            } as any,
            animation: isHovered ? google.maps.Animation.BOUNCE : null,
            zIndex: isHovered ? 9000 : 100 + stop.sortOrder
        };
    }

    lockedMarkerOptionsFor(d: RouteDeliveryDto): google.maps.MarkerOptions {
        return {
            label: {
                text: String(d.sortOrder),
                color: 'white',
                fontWeight: '900',
                fontSize: '12px'
            } as any,
            icon: {
                path: google.maps.SymbolPath.CIRCLE,
                scale: 12,
                fillColor: '#94a3b8',
                fillOpacity: 0.8,
                strokeWeight: 2,
                strokeColor: '#fff'
            } as any,
            zIndex: 50
        };
    }

    onMarkerClick(stop: PreviewStopDto): void {
        this.hoveredKey.set(this.keyOf(stop));
    }

    focusOnStop(stop: PreviewStopDto): void {
        if (stop.latitude == null || stop.longitude == null) return;
        this.mapCenter.set({ lat: stop.latitude, lng: stop.longitude });
        this.mapZoom.set(15);
        if (window.innerWidth < 1024) this.mobileView.set('map');
    }

    focusOnCandidate(row: CandidateRow): void {
        if (row.latitude == null || row.longitude == null) return;
        this.mapCenter.set({ lat: row.latitude, lng: row.longitude });
        this.mapZoom.set(15);
        if (window.innerWidth < 1024) this.mobileView.set('map');
    }

    loadCandidates(): void {
        this.loading.set(true);
        let ordersLoaded = false, tandasLoaded = false, consolidationsLoaded = false;
        const done = () => {
            if (ordersLoaded && tandasLoaded && consolidationsLoaded) {
                this.loading.set(false);
                if (this.selected().size > 0) this.refreshPreview();
            }
        };
        const editId = this.route.snapshot.paramMap.get('id');
        const currentRouteId = editId ? parseInt(editId, 10) : null;

        this.api.getOrders().subscribe({
            next: (items: OrderSummaryDto[]) => {
                const eligible = (items ?? []).filter(o =>
                    o.status !== 'Canceled'
                    && o.status !== 'Delivered'
                    && o.orderType !== 'PickUp'
                    && (currentRouteId != null
                        ? (!o.deliveryRouteId || o.deliveryRouteId === currentRouteId || o.status === 'NotDelivered')
                        : (!o.deliveryRouteId || o.status === 'NotDelivered'))
                );
                this.pendingOrders.set(eligible);
                ordersLoaded = true;
                done();
            },
            error: () => { ordersLoaded = true; done(); }
        });

        this.api.getOrderConsolidations().subscribe({
            next: items => {
                this.consolidations.set(items ?? []);
                consolidationsLoaded = true;
                done();
            },
            error: () => {
                this.consolidations.set([]);
                consolidationsLoaded = true;
                done();
            }
        });

        this.api.getAvailableTandas().subscribe({
            next: (list) => {
                this.availableTandas.set(list);
                tandasLoaded = true;
                done();
            },
            error: () => { tandasLoaded = true; done(); }
        });
    }

    formatOrderAge(row: CandidateRow): string {
        if (row.ageDays == null) return 'fecha por revisar';
        if (row.ageDays === 0) return 'hoy';
        return `hace ${row.ageDays} ${row.ageDays === 1 ? 'día' : 'días'}`;
    }

    private hasDifferentAlternativeAddress(order: OrderSummaryDto): boolean {
        const alternativeAddress = order.alternativeAddress?.trim();
        if (!alternativeAddress) return false;
        const clientAddress = order.clientAddress?.trim();
        return !clientAddress
            || alternativeAddress.toLocaleLowerCase('es-MX') !== clientAddress.toLocaleLowerCase('es-MX');
    }

    private getAgeDays(createdAt?: string | null): number | null {
        if (!createdAt) return null;
        const createdAtMs = Date.parse(createdAt);
        if (!Number.isFinite(createdAtMs) || createdAtMs > this.ageReferenceTime) return null;
        return Math.floor((this.ageReferenceTime - createdAtMs) / 86_400_000);
    }

    private getOldestOrderDate(orders: OrderSummaryDto[]): string | null {
        return orders
            .map(order => order.createdAt)
            .filter((createdAt): createdAt is string => this.getAgeDays(createdAt) != null)
            .sort((first, second) => Date.parse(first) - Date.parse(second))[0] ?? null;
    }

    private matchesAgeFilter(row: CandidateRow, filter: OrderAgeFilter): boolean {
        if (filter === 'all') return true;
        if (filter === 'unknown') return row.ageDays == null;
        if (row.ageDays == null) return false;
        if (filter === 'last15') return row.ageDays <= 15;
        if (filter === 'days16to30') return row.ageDays >= 16 && row.ageDays <= 30;
        return row.ageDays > 30;
    }

    private getKnownLocality(stop: PreviewStopDto): string | null {
        const candidate = this.candidates().find(row => row.key === this.keyOf(stop));
        const locality = this.coloniaService.classifyAddress(
            candidate?.address?.trim() || stop.clientAddress?.trim() || 'Entrega a domicilio',
            stop.latitude,
            stop.longitude,
            'Delivery'
        );

        if (locality.isPickup || locality.name === 'Otras Colonias') return null;
        return locality.name;
    }

    private getSweepStartPoint(): { lat: number; lng: number } {
        const lastLockedStop = [...this.lockedStops()].reverse().find(stop =>
            stop.latitude != null && stop.longitude != null
        );
        if (lastLockedStop?.latitude != null && lastLockedStop.longitude != null) {
            return { lat: lastLockedStop.latitude, lng: lastLockedStop.longitude };
        }

        const p = this.preview();
        if (p?.depotLatitude != null && p.depotLongitude != null) {
            return { lat: p.depotLatitude, lng: p.depotLongitude };
        }
        return this.depotPosition() ?? { lat: 27.4861, lng: -99.5069 };
    }

    runSecondSweep(): void {
        const currentPreview = this.preview();
        if (!currentPreview || currentPreview.stops.length === 0) return;

        const repeatedLocalities = this.repeatedLocalities();
        if (repeatedLocalities.length === 0) {
            this.toast.success('Las colonias reconocidas ya están agrupadas.');
            return;
        }

        if (currentPreview.stops.some(stop =>
            stop.latitude == null || stop.longitude == null
            || !Number.isFinite(stop.latitude) || !Number.isFinite(stop.longitude)
        )) {
            this.toast.error('No se puede hacer el segundo barrido: hay paradas sin coordenadas válidas.');
            return;
        }

        const result = sweepRouteByLocality(
            currentPreview.stops,
            this.getSweepStartPoint(),
            stop => this.getKnownLocality(stop)
        );
        if (!result) {
            this.toast.error('No se pudo mejorar el orden de las paradas.');
            return;
        }

        this.originalPreviewBeforeSweep = currentPreview;
        const orderedStops = result.orderedStops.map((stop, index) => ({
            ...stop,
            sortOrder: index + 1
        }));
        const averageSpeedMetersPerSecond = 25_000 / 3_600;
        this.secondSweepAudit.set({
            localities: result.repeatedLocalities,
            distanceBeforeMeters: result.distanceBeforeMeters,
            distanceAfterMeters: result.distanceAfterMeters
        });
        this.preview.set({
            ...currentPreview,
            stops: orderedStops,
            totalDistanceMeters: result.distanceAfterMeters,
            totalDurationSeconds: result.distanceAfterMeters / averageSpeedMetersPerSecond,
            polylineEncoded: undefined,
            optimizerMessage: 'Segundo barrido por cercanía geográfica y colonia. Distancia en línea recta y tiempo estimado a velocidad fija de 25 km/h.'
        });
        this.toast.success(`Paradas agrupadas por colonia: ${result.repeatedLocalities.join(', ')}.`);
    }

    restoreOriginalSweepOrder(): void {
        if (!this.originalPreviewBeforeSweep) return;
        this.preview.set(this.originalPreviewBeforeSweep);
        this.originalPreviewBeforeSweep = null;
        this.secondSweepAudit.set(null);
        this.toast.success('Se restauró el orden calculado originalmente.');
    }

    private summarizeOwners(consolidation: OrderConsolidationDto): ConsolidationOwnerSummaryDto[] {
        const grouped = new Map<number, ConsolidationOwnerSummaryDto>();
        for (const member of consolidation.orders) {
            const current = grouped.get(member.ownerClientId);
            if (current) {
                current.orderIds.push(member.orderId);
                current.total += member.order.total;
                current.balanceDue += member.order.balanceDue;
            } else {
                grouped.set(member.ownerClientId, {
                    ownerClientId: member.ownerClientId,
                    ownerName: member.ownerNameSnapshot,
                    orderIds: [member.orderId],
                    total: member.order.total,
                    balanceDue: member.order.balanceDue
                });
            }
        }
        return [...grouped.values()].sort((first, second) => first.ownerName.localeCompare(second.ownerName));
    }

    orderHasCoords(o: OrderSummaryDto): boolean {
        return o.clientLatitude != null && o.clientLongitude != null;
    }

    toggle(key: StopKey): void {
        const next = new Set(this.selected());
        if (next.has(key)) { next.delete(key); this.zoneSelectedKeys.delete(key); }
        else next.add(key);
        this.selected.set(next);
    }

    selectAllVisible(): void {
        const next = new Set(this.selected());
        for (const c of this.visibleCandidates()) next.add(c.key);
        this.selected.set(next);
    }

    // ── Selección por zona en el mapa ──

    onMapReady(map: google.maps.Map): void {
        this.mapInstance = map;
        const ov = new google.maps.OverlayView();
        ov.onAdd = () => {};
        ov.draw = () => {};
        ov.onRemove = () => {};
        ov.setMap(map);
        this.projectionOverlay = ov;
    }

    toggleZoneSelect(): void {
        if (this.zoneSelectMode()) {
            this.stopDrawing();
            return;
        }
        if (!this.mapInstance) {
            this.toast.show('El mapa aún no está listo', 'error');
            return;
        }

        if (this.isTouchDevice) {
            this.zoneSelectMode.set(true);
            return;
        }

        if (!google?.maps?.drawing) {
            this.toast.show('El mapa aún no está listo', 'error');
            return;
        }
        if (!this.drawingManager) this.initDrawingManager();
        this.drawingManager!.setMap(this.mapInstance);
        this.drawingManager!.setDrawingMode(google.maps.drawing.OverlayType.POLYGON);
        this.zoneSelectMode.set(true);
    }

    lassoStart(ev: PointerEvent): void {
        (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
        this.lassoActive = true;
        this.lassoPoints = [];
        this.addLassoPoint(ev);
    }

    lassoMove(ev: PointerEvent): void {
        if (this.lassoActive) this.addLassoPoint(ev);
    }

    lassoCancel(): void {
        this.lassoActive = false;
        this.lassoPoints = [];
        this.lassoPathD.set('');
    }

    private addLassoPoint(ev: PointerEvent): void {
        const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
        this.lassoPoints.push({ x: ev.clientX - rect.left, y: ev.clientY - rect.top });
        if (this.lassoPoints.length === 0) { this.lassoPathD.set(''); return; }
        const [first, ...rest] = this.lassoPoints;
        let d = `M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`;
        for (const p of rest) d += ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        this.lassoPathD.set(d + ' Z');
    }

    lassoEnd(ev: PointerEvent): void {
        if (!this.lassoActive) return;
        this.lassoActive = false;
        const pts = this.lassoPoints;
        this.lassoPoints = [];
        this.lassoPathD.set('');

        if (pts.length < 3) { this.stopDrawing(); return; }

        const projection = this.projectionOverlay?.getProjection();
        if (!projection) {
            this.toast.show('El mapa aún no está listo', 'error');
            this.stopDrawing();
            return;
        }

        const path: google.maps.LatLngLiteral[] = [];
        for (const p of pts) {
            const ll = projection.fromContainerPixelToLatLng(new google.maps.Point(p.x, p.y));
            if (ll) path.push({ lat: ll.lat(), lng: ll.lng() });
        }
        if (path.length < 3) { this.stopDrawing(); return; }

        const polygon = new google.maps.Polygon({
            ...this.zoneShapeStyle(),
            paths: path,
            map: this.mapInstance
        });
        this.zoneOverlays.push(polygon);
        this.hasZones.set(true);
        this.selectInsideShape(google.maps.drawing.OverlayType.POLYGON, polygon);
        this.stopDrawing();
    }

    private initDrawingManager(): void {
        const dm = new google.maps.drawing.DrawingManager({
            drawingControl: true,
            drawingControlOptions: {
                position: google.maps.ControlPosition.TOP_CENTER,
                drawingModes: [
                    google.maps.drawing.OverlayType.POLYGON,
                    google.maps.drawing.OverlayType.CIRCLE,
                    google.maps.drawing.OverlayType.RECTANGLE
                ]
            },
            polygonOptions: this.zoneShapeStyle(),
            circleOptions: this.zoneShapeStyle(),
            rectangleOptions: this.zoneShapeStyle()
        });

        dm.addListener('overlaycomplete', (e: google.maps.drawing.OverlayCompleteEvent) => {
            this.zoneOverlays.push(e.overlay as google.maps.MVCObject);
            this.hasZones.set(true);
            this.selectInsideShape(e.type, e.overlay);
            dm.setDrawingMode(null);
            this.zoneSelectMode.set(false);
            this.mapInstance?.setOptions({ gestureHandling: 'greedy' });
        });

        this.drawingManager = dm;
    }

    private zoneShapeStyle(): google.maps.PolygonOptions {
        return {
            fillColor: '#ec4899',
            fillOpacity: 0.12,
            strokeColor: '#ec4899',
            strokeWeight: 2,
            clickable: false,
            editable: false,
            zIndex: 10
        };
    }

    private selectInsideShape(type: google.maps.drawing.OverlayType, overlay: any): void {
        const inside = (lat: number, lng: number): boolean => {
            const point = new google.maps.LatLng(lat, lng);
            if (type === google.maps.drawing.OverlayType.POLYGON) {
                return google.maps.geometry.poly.containsLocation(point, overlay);
            }
            if (type === google.maps.drawing.OverlayType.RECTANGLE) {
                return (overlay.getBounds() as google.maps.LatLngBounds)?.contains(point) ?? false;
            }
            if (type === google.maps.drawing.OverlayType.CIRCLE) {
                const center = overlay.getCenter() as google.maps.LatLng;
                const radius = overlay.getRadius() as number;
                return google.maps.geometry.spherical.computeDistanceBetween(center, point) <= radius;
            }
            return false;
        };

        const next = new Set(this.selected());
        let added = 0;
        for (const c of this.candidates()) {
            if (c.latitude == null || c.longitude == null) continue;
            if (next.has(c.key)) continue;
            if (inside(c.latitude, c.longitude)) {
                next.add(c.key);
                this.zoneSelectedKeys.add(c.key);
                added++;
            }
        }

        if (added > 0) {
            this.selected.set(next);
            this.toast.show(`+${added} ${added === 1 ? 'clienta agregada' : 'clientas agregadas'} de la zona`, 'success');
        } else {
            this.toast.show('No hay clientas sin elegir dentro de la zona', 'info');
        }
    }

    private stopDrawing(): void {
        this.drawingManager?.setDrawingMode(null);
        this.zoneSelectMode.set(false);
        this.lassoActive = false;
        this.lassoPoints = [];
        this.lassoPathD.set('');
    }

    clearZones(): void {
        for (const ov of this.zoneOverlays) (ov as any).setMap?.(null);
        this.zoneOverlays = [];
        this.hasZones.set(false);

        if (this.zoneSelectedKeys.size > 0) {
            const next = new Set(this.selected());
            for (const k of this.zoneSelectedKeys) next.delete(k);
            this.selected.set(next);
            this.zoneSelectedKeys.clear();
        }
        this.stopDrawing();
    }

    clearSelection(): void {
        this.selected.set(new Set());
        this.preview.set(null);
        this.secondSweepAudit.set(null);
        this.originalPreviewBeforeSweep = null;
    }

    onSearchChange(): void {
        this.searchSignal.set(this.searchTerm);
    }

    refreshPreview(): void {
        this.previewRequestSubscription?.unsubscribe();
        this.previewRequestSubscription = undefined;
        this.originalPreviewBeforeSweep = null;
        this.secondSweepAudit.set(null);

        const orderIds = this.selectedRows()
            .filter(row => row.kind === 'Order')
            .flatMap(row => row.orderIds ?? [Number(row.rawId)]);
        const tandaIds: string[] = [];
        for (const row of this.selectedRows()) {
            if (row.kind === 'Tanda') tandaIds.push(String(row.rawId));
        }

        if (orderIds.length === 0 && tandaIds.length === 0) {
            this.preview.set(null);
            this.loadingPreview.set(false);
            return;
        }

        this.loadingPreview.set(true);
        const depot = this.depotPosition();
        this.previewRequestSubscription = this.api.previewRoute(
            orderIds,
            tandaIds,
            depot?.lat,
            depot?.lng,
            this.editRouteId(),
            this.useRoadOptimizer()
        ).subscribe({
            next: (res) => {
                this.preview.set(res);
                this.loadingPreview.set(false);
            },
            error: () => {
                this.loadingPreview.set(false);
                this.toast.error('No se pudo calcular el preview');
            }
        });
    }

    autoGeocodeSelected(): void {
        const clientIds = this.selectedWithoutCoords()
            .filter(row => row.consolidationId == null)
            .map(r => r.clientId)
            .filter((id): id is number => id != null);
        if (clientIds.length === 0) {
            if (this.selectedWithoutCoords().some(row => row.consolidationId != null)) {
                this.toast.error('Marca en el mapa el domicilio elegido para esta bolsa.');
            }
            return;
        }

        this.geocodingNow.set(true);
        this.api.bulkGeocodeClients(clientIds).subscribe({
            next: (results) => {
                this.geocodingNow.set(false);
                const ok = results.filter(r => r.success).length;
                const fail = results.length - ok;
                if (ok > 0) this.toast.success(`${ok} ${ok === 1 ? 'dirección resuelta' : 'direcciones resueltas'}`);
                if (fail > 0) this.toast.error(`${fail} no se pudieron geocodificar. Captúralas manualmente.`);
                this.loadCandidates();
                setTimeout(() => this.refreshPreview(), 300);
            },
            error: () => {
                this.geocodingNow.set(false);
                this.toast.error('Error al geocodificar');
            }
        });
    }

    save(): void {
        if (!this.canSave()) return;

        const stops = this.preview()?.stops ?? [];
        const orderIds: number[] = [];
        const tandaIds: string[] = [];
        const orderedStopIds: string[] = [];

        for (const s of stops) {
            if (s.kind === 'Order' && s.orderId != null) {
                orderIds.push(...(s.consolidationOrderIds ?? [s.orderId]));
                orderedStopIds.push(s.consolidationId != null ? `bag:${s.consolidationId}` : `order:${s.orderId}`);
            } else if (s.kind === 'Tanda' && s.tandaParticipantId) {
                tandaIds.push(s.tandaParticipantId);
                orderedStopIds.push(`tanda:${s.tandaParticipantId}`);
            }
        }

        this.saving.set(true);
        const routeId = this.editRouteId();

        if (routeId != null) {
            this.api.recomposeRoute(
                routeId,
                orderIds,
                tandaIds,
                orderedStopIds,
                this.useRoadOptimizer()
            ).subscribe({
                next: (res) => {
                    this.saving.set(false);
                    if (res.skipped && res.skipped.length > 0) {
                        this.toast.error(`Ruta actualizada: ${res.skipped.length} no entraron`);
                    } else {
                        this.toast.success('Ruta recompuesta exitosamente');
                    }
                    this.router.navigate(['/admin/routes']);
                },
                error: (err) => {
                    this.saving.set(false);
                    this.toast.error(err.error?.message || 'Error al actualizar la ruta');
                }
            });
        } else {
            this.api.createRoute(
                orderIds,
                false,
                tandaIds,
                true,
                orderedStopIds,
                this.routeName.trim() || undefined
            ).subscribe({
                next: (res) => {
                    this.saving.set(false);
                    if (res.skipped && res.skipped.length > 0) {
                        this.toast.error(`Ruta creada: ${res.skipped.length} no entraron`);
                    } else {
                        this.toast.success('Ruta creada y optimizada');
                    }
                    this.router.navigate(['/admin/routes']);
                },
                error: (err) => {
                    this.saving.set(false);
                    if (this.tryOpenBagsGate(err)) return;
                    this.toast.error(err.error?.message || 'Error al guardar la ruta');
                }
            });
        }
    }

    // ── Puerta de bolsas ──

    private tryOpenBagsGate(err: HttpErrorResponse): boolean {
        const payload = err.error as RoutePackagesRequiredDto | null;
        if (payload?.code === 'PACKAGES_REQUIRED' && Array.isArray(payload.orders)) {
            this.bagsGate.set(payload.orders.map(order => ({
                id: order.id,
                clientName: order.clientName,
                count: order.totalPackages ?? null
            })));
            return true;
        }
        return false;
    }

    setGateBags(id: number, count: number | null): void {
        this.bagsGate.update(g => g ? g.map(o => o.id === id ? { ...o, count } : o) : g);
    }

    bumpGateBags(id: number): void {
        this.bagsGate.update(g => g ? g.map(o =>
            o.id === id ? { ...o, count: (o.count && o.count > 0 ? o.count : 5) + 1 } : o) : g);
    }

    allGateNoBags(): void {
        this.bagsGate.update(g => g ? g.map(o => ({ ...o, count: 0 })) : g);
    }

    cancelBagsGate(): void {
        this.bagsGate.set(null);
    }

    confirmGateAndSave(): void {
        const g = this.bagsGate();
        if (!g || !this.allGateResolved()) return;
        this.savingGate.set(true);
        forkJoin(g.map(o => this.api.setOrderPackages(o.id, o.count, true))).subscribe({
            next: () => {
                this.savingGate.set(false);
                this.bagsGate.set(null);
                this.save();
            },
            error: () => {
                this.savingGate.set(false);
                this.toast.error('No se pudieron guardar las bolsas. Intenta de nuevo.');
            }
        });
    }

    private decodePolyline(encoded: string): google.maps.LatLngLiteral[] {
        const path: google.maps.LatLngLiteral[] = [];
        let index = 0, lat = 0, lng = 0;
        while (index < encoded.length) {
            let b: number, shift = 0, result = 0;
            do { b = encoded.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
            lat += (result & 1) ? ~(result >> 1) : (result >> 1);
            shift = 0; result = 0;
            do { b = encoded.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
            lng += (result & 1) ? ~(result >> 1) : (result >> 1);
            path.push({ lat: lat / 1e5, lng: lng / 1e5 });
        }
        return path;
    }

    private buildApproxPolyline(stops: PreviewStopDto[]): google.maps.LatLngLiteral[] {
        const startPoint = this.getSweepStartPoint();
        const geocoded = stops.filter(s => s.latitude != null && s.longitude != null);
        if (geocoded.length === 0) return [];
        return [
            startPoint,
            ...geocoded.map(s => ({ lat: s.latitude!, lng: s.longitude! }))
        ];
    }

    openAddressPicker(row: CandidateRow, event: Event): void {
        event.preventDefault();
        event.stopPropagation();
        this.pickingAddressFor.set(row);
    }

    openPackageAdder(row: CandidateRow, event: Event): void {
        event.preventDefault();
        event.stopPropagation();
        this.addingPackagesFor.set(row);
        this.packagesToAdd.set(1);
    }

    closePackageAdder(): void {
        this.addingPackagesFor.set(null);
        this.packagesToAdd.set(1);
    }

    changePackagesToAdd(delta: number): void {
        this.packagesToAdd.update(count => Math.max(1, count + delta));
    }

    addPackagesToOrder(row: CandidateRow): void {
        if (row.kind !== 'Order' || typeof row.rawId !== 'number') return;

        const count = this.packagesToAdd();
        this.generatingPackagesFor.set(row.key);
        this.api.generatePackages(row.rawId, { count }).subscribe({
            next: () => {
                this.toast.success(`${count} ${count === 1 ? 'bolsa agregada' : 'bolsas agregadas'} para ${row.clientName}`);
                this.generatingPackagesFor.set(null);
                this.closePackageAdder();
                this.loadCandidates();
            },
            error: (error) => {
                this.generatingPackagesFor.set(null);
                this.toast.error(error.error?.message || 'No se pudieron agregar las bolsas');
            }
        });
    }

    onAddressConfirmed(result: { address: string; lat: number; lng: number; deliveryInstructions: string }): void {
        const row = this.pickingAddressFor();
        if (!row || !row.clientId) { this.pickingAddressFor.set(null); return; }
        const saveCoordinates = row.consolidationId != null
            ? this.api.setOrderConsolidationCoordinates(
                row.consolidationId,
                result.lat,
                result.lng,
                result.address,
                result.deliveryInstructions)
            : this.api.setClientCoordinates(
                row.clientId,
                result.lat,
                result.lng,
                result.address,
                result.deliveryInstructions);
        saveCoordinates.subscribe({
            next: () => {
                this.toast.success(`Dirección guardada para ${row.clientName}`);
                this.pickingAddressFor.set(null);
                this.loadCandidates();
                setTimeout(() => this.refreshPreview(), 400);
            },
            error: () => {
                this.toast.error('No se pudo guardar la dirección');
                this.pickingAddressFor.set(null);
            }
        });
    }

    goBack(): void {
        this.router.navigate(['/admin/routes']);
    }

    formatDistance(meters: number): string {
        if (!meters) return '—';
        const km = meters / 1000;
        return km < 1 ? `${Math.round(meters)} m` : `${km.toFixed(1)} km`;
    }

    formatDuration(seconds: number): string {
        if (!seconds) return '—';
        const m = Math.round(seconds / 60);
        if (m < 60) return `${m} min`;
        const h = Math.floor(m / 60);
        const rem = m % 60;
        return `${h}h ${rem}m`;
    }
}
