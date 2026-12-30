import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TandaService } from '../../../core/services/tanda.service';
import { ApiService } from '../../../core/services/api.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../../shared/components/app-icon/app-icon.registry';
import {
  PublicPayoutAccountDto,
  TandaParticipantPublicViewDto,
  TandaViewDto,
} from '../../../core/models';

interface MpCardFormInstance {
  unmount: () => void;
  getCardFormData: () => { token?: string; paymentMethodId?: string };
}

@Component({
  selector: 'app-tanda-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, AppIconComponent],
  styleUrl: './tanda-view.component.css',
  template: `
    <div class="tv-page">
      <div class="relative z-10 mx-auto max-w-md space-y-6 pt-3">
        @if (loading()) {
          <div class="flex min-h-[60vh] flex-col items-center justify-center text-center">
            <div class="mb-4 h-12 w-12 animate-spin rounded-full border-4 border-pink-200 border-t-pink-600"></div>
            <p class="font-bold text-pink-700 animate-pulse">Cargando tu tanda...</p>
          </div>
        } @else if (error()) {
          <div class="tv-card flex min-h-[50vh] flex-col items-center justify-center p-8 text-center">
            <span class="icon-tile icon-tile-lg mb-4">
              <app-icon name="search" [size]="28" />
            </span>
            <h1 class="tv-heading text-2xl font-black text-pink-950">Tanda no encontrada</h1>
            <p class="mt-2 text-sm font-medium text-pink-700">Verifica que el enlace sea correcto o solicita uno nuevo a tu vendedora.</p>
          </div>
        } @else if (tanda(); as t) {
          <!-- ══ HERO HEADER ══ -->
          <header class="text-center">
            <div class="mx-auto mb-3 flex h-16 w-16 items-center justify-center overflow-hidden rounded-3xl border-2 border-white bg-gradient-to-br from-pink-400 to-rose-500 text-white shadow-lg">
              @if (t.businessLogoUrl) {
                <img [src]="t.businessLogoUrl" [alt]="t.businessName || 'Tienda'" class="h-full w-full object-cover" />
              } @else {
                <app-icon name="gift" [size]="28" />
              }
            </div>
            <p class="inline-flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-pink-500">
              <app-icon name="sparkles" [size]="12" />
              <span>{{ t.businessName || "Neni's App" }} · Tanda Comunitaria</span>
            </p>
            <h1 class="tv-heading mt-1 text-2xl font-black tracking-tight text-pink-950 sm:text-3xl">
              {{ t.name }}
            </h1>
            <p class="mt-1 inline-flex items-center justify-center gap-1.5 text-xs font-bold text-pink-600">
              <app-icon name="shopping-bag" [size]="14" />
              <span>{{ t.productName }}</span>
            </p>
          </header>

          <!-- ══ STICKY PILL TABS ══ -->
          <nav class="tv-pill-nav sticky top-3 z-30" aria-label="Vistas de la tanda">
            <button type="button" class="tv-pill-btn"
                    [class.is-active]="activeTab() === 'summary'"
                    (click)="activeTab.set('summary')">
              <app-icon name="flower" [size]="15" />
              <span>Mi Tanda</span>
            </button>
            <button type="button" class="tv-pill-btn"
                    [class.is-active]="activeTab() === 'transparency'"
                    (click)="activeTab.set('transparency')">
              <app-icon name="users" [size]="15" />
              <span>Grupo ({{ t.participants.length }})</span>
            </button>
          </nav>

          @if (activeTab() === 'summary') {
            <div class="space-y-6">
              <!-- Progreso Circular -->
              <section class="tv-card flex flex-col items-center p-6 text-center">
                <span class="mb-3 inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-pink-500">
                  <span>Progreso de tu Tanda</span>
                  <app-icon name="heart" [size]="12" [filled]="true" class="text-pink-500" />
                </span>

                <div class="relative mb-4 flex h-36 w-36 items-center justify-center">
                  <svg class="h-full w-full -rotate-90" viewBox="0 0 144 144" aria-hidden="true">
                    <circle cx="72" cy="72" r="62" stroke="#f8d8e6" stroke-width="10" fill="transparent" />
                    <circle cx="72" cy="72" r="62" stroke="#e04289" stroke-width="10" stroke-linecap="round" fill="transparent"
                            class="transition-all duration-700"
                            [attr.stroke-dasharray]="389.5"
                            [attr.stroke-dashoffset]="progressOffset()" />
                  </svg>
                  <div class="absolute inset-0 flex flex-col items-center justify-center">
                    <span class="tv-heading text-3xl font-black leading-none text-pink-950">{{ displayCurrentWeek() }}</span>
                    <span class="mt-0.5 text-[9px] font-black uppercase tracking-wider text-pink-500">Semana</span>
                  </div>
                </div>

                <p class="text-sm font-bold text-pink-950">
                  Semana <span class="font-black text-pink-600">{{ displayCurrentWeek() }}</span> de <span class="font-black text-pink-600">{{ t.totalWeeks }}</span>
                </p>

                <div class="mt-2.5 inline-flex items-center gap-2 rounded-2xl border-2 border-white bg-gradient-to-r from-pink-100/80 via-white to-purple-100/80 px-4 py-2 shadow-sm">
                  <app-icon name="coins" [size]="16" class="text-pink-600" />
                  <span class="text-xs font-black text-pink-900">
                    Abono semanal: {{ activeWeeklyAmount() | currency:'MXN':'symbol-narrow':'1.0-0' }}
                  </span>
                </div>

                @if (t.currentParticipant; as me) {
                  <div class="mt-4 grid w-full grid-cols-3 gap-2 text-center">
                    <div class="rounded-2xl bg-pink-50/80 p-2.5">
                      <p class="text-[9px] font-black uppercase text-pink-400">Tu turno</p>
                      <p class="text-base font-black text-pink-950">#{{ me.assignedTurn }}</p>
                    </div>
                    <div class="rounded-2xl bg-emerald-50/80 p-2.5">
                      <p class="text-[9px] font-black uppercase text-emerald-600">Abonado</p>
                      <p class="text-sm font-black text-emerald-800">{{ me.collectedAmount | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
                    </div>
                    <div class="rounded-2xl bg-rose-50/80 p-2.5">
                      <p class="text-[9px] font-black uppercase text-rose-500">Pendiente</p>
                      <p class="text-sm font-black text-rose-700">{{ me.balanceDue | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
                    </div>
                  </div>
                }
              </section>

              <!-- Banner Ganadora de la Semana -->
              @if (isWinnerThisWeek()) {
                <div class="relative overflow-hidden rounded-[2rem] border-2 border-white bg-gradient-to-br from-pink-500 via-rose-500 to-purple-600 p-6 text-center text-white shadow-xl">
                  <app-icon name="gift" [size]="84" class="pointer-events-none absolute -right-3 -top-3 text-white/20 rotate-12" />
                  <h2 class="tv-heading inline-flex items-center justify-center gap-2 text-xl font-black uppercase tracking-wider">
                    <app-icon name="sparkles" [size]="20" />
                    <span>¡ES TU TURNO!</span>
                  </h2>
                  <p class="mt-1 text-xs font-medium opacity-95">Esta semana el producto de la tanda es para ti. ¡Felicidades!</p>
                </div>
              }

              <!-- ══ SUBIR COMPROBANTE DE PAGO (ENLACE PERSONAL) ══ -->
              @if (t.currentParticipant; as me) {
                <section class="tv-card space-y-5 p-5 sm:p-6" aria-label="Enviar comprobante de pago">
                  <div class="flex items-start gap-3">
                    <span class="icon-tile">
                      <app-icon name="camera" [size]="22" />
                    </span>
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-[10px] font-black uppercase tracking-widest text-pink-500">Hola, {{ me.name }}</span>
                        <span class="inline-flex items-center gap-1 rounded-full bg-pink-100 px-2 py-0.5 text-[9px] font-black text-pink-700">
                          <app-icon name="sparkles" [size]="10" />
                          <span>Cualquier día</span>
                        </span>
                      </div>
                      <h2 class="mt-0.5 text-lg font-black leading-tight text-pink-950">Sube tu comprobante de abono</h2>
                      <p class="mt-1 text-xs font-medium leading-relaxed text-pink-700/85">
                        Transfiere o deposita, tómale foto a tu ticket y súbelo aquí. {{ t.businessName || 'Tu vendedora' }} validará tu pago.
                      </p>
                    </div>
                  </div>

                  @if (me.items && me.items.length > 0) {
                    <div class="rounded-2xl border border-pink-100 bg-pink-50/50 p-3.5">
                      <p class="mb-2 text-[10px] font-black uppercase tracking-widest text-pink-500">Tus artículos</p>
                      <div class="space-y-1.5">
                        @for (item of me.items; track item.id) {
                          <div class="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs">
                            <span class="font-bold text-pink-950">{{ item.quantity }}× {{ item.productName }}{{ item.variant ? ' · ' + item.variant : '' }}</span>
                            @if (item.weeklyAmount) {
                              <span class="shrink-0 font-black text-pink-700">{{ (item.weeklyAmount * item.quantity) | currency:'MXN':'symbol-narrow':'1.0-0' }}/sem</span>
                            }
                          </div>
                        }
                      </div>
                    </div>
                  }

                  @if (isAllWeeksPaid()) {
                    <div class="flex flex-col items-center space-y-2 rounded-3xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-6 text-center">
                      <span class="icon-tile icon-tile-lg icon-tile-emerald">
                        <app-icon name="party" [size]="28" />
                      </span>
                      <h3 class="text-base font-black text-emerald-950">¡Tanda 100% Pagada!</h3>
                      <p class="text-xs font-medium leading-relaxed text-emerald-700">
                        ¡Felicidades, hermosa! Has completado todas las semanas de esta tanda. Gracias por tu confianza y puntualidad.
                      </p>
                    </div>
                  } @else {
                    <div class="space-y-2 rounded-2xl border border-pink-100 bg-pink-50/50 p-4">
                      <div class="flex items-center justify-between gap-2">
                        <label for="proof-week-select" class="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-pink-600">
                          <app-icon name="calendar" [size]="13" />
                          <span>¿Qué semana pagas?</span>
                        </label>
                        @if (selectedWeekStatus(); as status) {
                          <span class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] font-black uppercase" [ngClass]="status.badgeClass">
                            <app-icon [name]="status.icon" [size]="11" />
                            <span>{{ status.badge }}</span>
                          </span>
                        }
                      </div>

                      <select id="proof-week-select"
                              class="tv-input cursor-pointer"
                              [ngModel]="selectedProofWeek()"
                              (ngModelChange)="selectWeekForProof($event)">
                        @for (opt of weekOptions(); track opt.week) {
                          <option [value]="opt.week">{{ opt.label }}</option>
                        }
                      </select>

                      <div class="flex items-center justify-between px-1 pt-1 text-xs">
                        <span class="font-bold text-pink-600">Abono correspondiente:</span>
                        <span class="text-sm font-black text-pink-950">{{ me.weeklyAmount | currency:'MXN':'symbol-narrow':'1.0-0' }}</span>
                      </div>
                    </div>

                    @if (selectedWeekStatus(); as status) {
                      @if (status.status === 'paid') {
                        <div class="flex items-center gap-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-4 py-3.5 text-xs text-emerald-800">
                          <span class="icon-tile icon-tile-sm icon-tile-emerald">
                            <app-icon name="check-circle" [size]="18" />
                          </span>
                          <div>
                            <p class="font-black">Semana {{ status.week }} ya está liquidada</p>
                            <p class="mt-0.5 text-[11px] font-medium text-emerald-700">Si deseas adelantar un abono futuro, elige otra semana arriba.</p>
                          </div>
                        </div>
                      } @else if (status.status === 'pending_review') {
                        <div class="space-y-1 rounded-2xl border-2 border-amber-200 bg-amber-50 px-4 py-3.5 text-xs text-amber-800">
                          <p class="inline-flex items-center gap-1.5 font-black">
                            <app-icon name="clock" [size]="15" class="text-amber-600" />
                            <span>Comprobante en revisión (Semana {{ status.week }})</span>
                          </p>
                          <p class="text-[11px] font-medium text-amber-700">Ya recibimos tu foto. En cuanto se apruebe, tu abono aparecerá aquí automáticamente.</p>
                          @if (status.proof) {
                            <p class="pt-1 text-[10px] font-bold text-amber-700">
                              Enviado: {{ status.proof.submittedAt | date:'dd MMM yyyy, HH:mm' }} · {{ status.proof.amountClaimed | currency:'MXN':'symbol-narrow':'1.0-0' }}
                            </p>
                          }
                        </div>
                      } @else {
                        @if (status.status === 'rejected') {
                          <div class="space-y-1 rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                            <p class="inline-flex items-center gap-1.5 font-black">
                              <app-icon name="alert-circle" [size]="15" class="text-rose-600" />
                              <span>Necesitamos una nueva foto para la Semana {{ status.week }}</span>
                            </p>
                            <p class="text-[11px] font-medium text-rose-700">
                              Motivo: {{ status.proof?.rejectionReason || 'El comprobante previo no se pudo validar con claridad.' }}
                            </p>
                          </div>
                        }

                        <div class="space-y-3">
                          @if (!proofPreviewUrl()) {
                            <div class="rounded-2xl border-2 border-dashed border-pink-200 bg-gradient-to-b from-pink-50/70 to-purple-50/40 p-4">
                              <p class="mb-3 text-center text-[10px] font-black uppercase tracking-widest text-pink-600">
                                Adjuntar foto del comprobante
                              </p>
                              <div class="grid grid-cols-2 gap-3">
                                <label class="flex min-h-[78px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-pink-200 bg-white p-3 text-center text-[10px] font-black uppercase text-pink-800 shadow-sm active:scale-95 transition">
                                  <app-icon name="camera" [size]="24" class="text-pink-600" />
                                  <span>Tomar foto</span>
                                  <input type="file" class="hidden" accept="image/jpeg,image/png,image/webp" capture="environment" (change)="onProofSelected($event)">
                                </label>
                                <label class="flex min-h-[78px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-pink-200 bg-white p-3 text-center text-[10px] font-black uppercase text-pink-800 shadow-sm active:scale-95 transition">
                                  <app-icon name="image" [size]="24" class="text-pink-600" />
                                  <span>Galería</span>
                                  <input type="file" class="hidden" accept="image/jpeg,image/png,image/webp" (change)="onProofSelected($event)">
                                </label>
                              </div>
                              <p class="mt-3 text-center text-[10px] font-bold text-pink-500">JPG, PNG o WEBP (hasta 8 MB)</p>
                            </div>
                          } @else {
                            <div class="space-y-2 rounded-2xl border-2 border-pink-300 bg-white p-3 shadow-sm">
                              <div class="flex items-center justify-between gap-2 border-b border-pink-100 pb-1.5">
                                <span class="inline-flex items-center gap-1.5 text-[10px] font-black uppercase text-pink-600">
                                  <app-icon name="sparkles" [size]="13" />
                                  <span>Vista previa</span>
                                </span>
                                <button type="button" (click)="clearSelectedProof()" class="inline-flex min-h-9 items-center gap-1 rounded-full bg-rose-50 px-3 py-1 text-[10px] font-black text-rose-600">
                                  <app-icon name="x" [size]="12" />
                                  <span>Cambiar foto</span>
                                </button>
                              </div>
                              <div class="flex max-h-52 items-center justify-center overflow-hidden rounded-xl bg-pink-50">
                                <img [src]="proofPreviewUrl()" alt="Comprobante seleccionado" class="max-h-52 w-full object-contain">
                              </div>
                              <p class="truncate px-1 text-[10px] font-bold text-pink-700">{{ proofFileName() }}</p>
                            </div>
                          }

                          @if (proofError()) {
                            <div class="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600">
                              <app-icon name="alert-triangle" [size]="15" class="shrink-0" />
                              <span>{{ proofError() }}</span>
                            </div>
                          }

                          <button type="button" (click)="submitPaymentProof()" [disabled]="!proofFile() || proofUploading()" class="tv-btn-primary w-full">
                            @if (proofUploading()) {
                              <span class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></span>
                              <span>Enviando comprobante...</span>
                            } @else {
                              <app-icon name="upload" [size]="16" />
                              <span>Enviar comprobante (Semana {{ status.week }})</span>
                            }
                          </button>
                        </div>
                      }
                    }
                  }

                  @if (me.paymentProofs && me.paymentProofs.length > 0) {
                    <div class="border-t border-pink-100 pt-3">
                      <button type="button" (click)="showProofHistory.update(v => !v)" class="flex min-h-11 w-full items-center justify-between py-1 text-left text-pink-800">
                        <span class="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest">
                          <app-icon name="file-text" [size]="14" class="text-pink-500" />
                          <span>Historial de comprobantes ({{ me.paymentProofs.length }})</span>
                        </span>
                        <app-icon name="chevron-down" [size]="16" class="text-pink-400 transition-transform" [class.rotate-180]="showProofHistory()" />
                      </button>

                      @if (showProofHistory()) {
                        <div class="mt-3 space-y-2">
                          @for (p of me.paymentProofs; track p.id) {
                            <div class="flex items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                                 [ngClass]="p.status === 'Pending' ? 'border-amber-200 bg-amber-50/70' : p.status === 'Rejected' ? 'border-rose-200 bg-rose-50/70' : 'border-emerald-200 bg-emerald-50/70'">
                              <div class="min-w-0">
                                <p class="font-black text-pink-950">Semana {{ p.weekNumber }} · {{ p.amountClaimed | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
                                @if (p.ocrAmount || p.depositDate) {
                                  <p class="text-[10px] font-bold text-purple-700">
                                    OCR: {{ (p.ocrAmount || p.amountClaimed) | currency:'MXN':'symbol-narrow':'1.2-2' }}{{ p.depositDate ? ' · ' + (p.depositDate | date:'dd/MM/yyyy HH:mm') : '' }}
                                  </p>
                                }
                                <p class="text-[10px] text-pink-600">{{ p.submittedAt | date:'dd MMM yyyy, HH:mm' }}</p>
                                @if (p.rejectionReason) {
                                  <p class="mt-0.5 text-[10px] font-bold text-rose-700">Motivo: {{ p.rejectionReason }}</p>
                                }
                              </div>
                              <span class="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[9px] font-black uppercase"
                                    [ngClass]="p.status === 'Pending' ? 'bg-amber-100 text-amber-800' : p.status === 'Rejected' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'">
                                <app-icon [name]="p.status === 'Pending' ? 'clock' : p.status === 'Rejected' ? 'alert-circle' : 'check-circle'" [size]="11" />
                                <span>{{ p.status === 'Pending' ? 'En revisión' : p.status === 'Rejected' ? 'Rechazado' : 'Aprobado' }}</span>
                              </span>
                            </div>
                          }
                        </div>
                      }
                    </div>
                  }
                </section>
              }

              <!-- ══ FORMAS DE PAGO (MULTI-TIENDA DINÁMICO) ══ -->
              <section class="tv-card space-y-4 p-5 sm:p-6" aria-label="Formas de pago">
                <div class="text-center">
                  <h2 class="tv-heading inline-flex items-center justify-center gap-2 text-lg font-black text-pink-950">
                    <app-icon name="wallet" [size]="19" class="text-pink-600" />
                    <span>Formas de Pago</span>
                  </h2>
                  <p class="text-[10px] font-bold uppercase tracking-widest text-pink-500">Toca para copiar los datos</p>
                </div>

                <div class="grid gap-1.5 rounded-2xl border border-pink-100 bg-pink-50/70 p-1"
                     [style.grid-template-columns]="t.mercadoPagoPublicKey ? 'repeat(3, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))'">
                  <button type="button" (click)="setPaymentTab('transfer')"
                          class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition"
                          [ngClass]="paymentTab() === 'transfer' ? 'bg-pink-700 text-white shadow-sm' : 'text-pink-600'">
                    <app-icon name="landmark" [size]="14" />
                    <span>Transfer</span>
                  </button>
                  @if (t.mercadoPagoPublicKey) {
                    <button type="button" (click)="setPaymentTab('card')"
                            class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition"
                            [ngClass]="paymentTab() === 'card' ? 'bg-pink-700 text-white shadow-sm' : 'text-pink-600'">
                      <app-icon name="credit-card" [size]="14" />
                      <span>Tarjeta</span>
                    </button>
                  }
                  <button type="button" (click)="setPaymentTab('cash')"
                          class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition"
                          [ngClass]="paymentTab() === 'cash' ? 'bg-pink-700 text-white shadow-sm' : 'text-pink-600'">
                    <app-icon name="banknote" [size]="14" />
                    <span>Efectivo</span>
                  </button>
                </div>

                @switch (paymentTab()) {
                  @case ('transfer') {
                    @if (t.paymentAccounts && t.paymentAccounts.length > 0) {
                      <div class="space-y-3">
                        @for (account of t.paymentAccounts; track account.id) {
                          <article class="rounded-2xl border border-pink-100 bg-gradient-to-br from-white to-pink-50/60 p-4 shadow-sm">
                            <div class="mb-2 flex items-start justify-between gap-2">
                              <div class="min-w-0">
                                <p class="truncate text-xs font-black uppercase tracking-wider text-pink-950">{{ account.alias || account.kindLabel }}</p>
                                <p class="text-[10px] font-bold text-pink-500">{{ account.bankName || account.kindLabel }}</p>
                              </div>
                              @if (account.isDefault) {
                                <span class="shrink-0 rounded-full bg-pink-100 px-2 py-0.5 text-[9px] font-black text-pink-700">Principal</span>
                              }
                            </div>

                            <button type="button" (click)="copyText(account.accountNumber)"
                                    class="flex min-h-14 w-full items-center justify-between gap-2 rounded-xl border border-pink-200 bg-white px-3.5 py-2.5 text-left active:scale-[0.99] transition">
                              <span class="min-w-0">
                                <span class="block text-[9px] font-black uppercase text-pink-400">{{ payoutNumberLabel(account) }}</span>
                                <span class="block break-all font-mono text-sm font-black tracking-wider text-pink-950">{{ formatPayoutAccountNumber(account) }}</span>
                              </span>
                              <span class="inline-flex shrink-0 items-center gap-1 rounded-lg bg-pink-50 px-2.5 py-1.5 text-[10px] font-black text-pink-700">
                                <app-icon name="copy" [size]="12" />
                                <span>Copiar</span>
                              </span>
                            </button>

                            <p class="mt-2 text-[11px] font-bold text-pink-700">A nombre de: <strong class="text-pink-950">{{ account.holderName }}</strong></p>
                            @if (account.notes) {
                              <p class="mt-1.5 rounded-xl bg-pink-50 px-3 py-1.5 text-[11px] text-pink-700">{{ account.notes }}</p>
                            }
                          </article>
                        }
                      </div>
                    } @else {
                      <div class="rounded-2xl border border-dashed border-pink-200 bg-pink-50/50 p-4 text-center text-xs text-pink-700">
                        <p class="font-black">{{ t.businessName || 'Esta tienda' }} aún no registra cuentas bancarias.</p>
                        <p class="mt-1 text-[11px] text-pink-500">Escríbele a tu vendedora para solicitar los datos de depósito.</p>
                      </div>
                    }
                  }

                  @case ('card') {
                    <div class="rounded-2xl border border-pink-100 bg-white p-4 space-y-4">
                      @if (!mpResult()) {
                        @if (!t.currentParticipant) {
                          <div>
                            <label class="mb-1 block text-[10px] font-black uppercase tracking-wider text-pink-600">¿Quién eres?</label>
                            <select class="tv-input" [ngModel]="selectedParticipantId()" (ngModelChange)="selectedParticipantId.set($event)">
                              <option [ngValue]="null" disabled>Selecciona tu nombre...</option>
                              @for (p of t.participants; track p.id) {
                                <option [ngValue]="p.id">{{ p.name }} — Turno #{{ p.assignedTurn }}</option>
                              }
                            </select>
                          </div>
                        }
                        <form id="mp-card-form" class="space-y-3">
                          <div id="mp-cardNumber" class="tv-mp-field"></div>
                          <div class="grid grid-cols-2 gap-2.5">
                            <div id="mp-expirationDate" class="tv-mp-field"></div>
                            <div id="mp-securityCode" class="tv-mp-field"></div>
                          </div>
                          <input type="text" id="mp-cardholderName" class="tv-input" placeholder="Nombre en la tarjeta">
                          <select id="mp-issuer" class="hidden"></select>
                          <select id="mp-installments" class="hidden"></select>
                          <input type="email" id="mp-cardholderEmail" class="tv-input" placeholder="Correo electrónico" autocomplete="email">
                          @if (mpFetching()) {
                            <p class="text-center text-xs font-bold text-pink-500">Identificando tarjeta...</p>
                          }
                          <button type="submit" class="tv-btn-primary w-full" [disabled]="mpProcessing() || !selectedParticipantId()">
                            <app-icon name="credit-card" [size]="16" />
                            <span>{{ mpProcessing() ? 'Procesando...' : 'Pagar mi semana (' + (activeWeeklyAmount() | currency:'MXN':'symbol-narrow':'1.0-0') + ')' }}</span>
                          </button>
                        </form>
                        <p class="flex items-center justify-center gap-1.5 text-[10px] font-bold text-pink-500">
                          <app-icon name="shield-check" [size]="13" />
                          <span>Protegido por MercadoPago</span>
                        </p>
                      } @else {
                        <div class="space-y-2 py-4 text-center">
                          @if (mpResult()?.status === 'approved') {
                            <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                              <app-icon name="check" [size]="24" />
                            </div>
                            <h3 class="text-base font-black text-emerald-900">¡Abono realizado!</h3>
                            <p class="text-xs text-emerald-700">Tu pago fue registrado con éxito.</p>
                          } @else {
                            <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                              <app-icon name="x" [size]="24" />
                            </div>
                            <h3 class="text-base font-black text-rose-900">Pago no procesado</h3>
                            <p class="text-xs text-rose-600">{{ mpResult()?.message }}</p>
                            <button type="button" (click)="retryCardPayment()" class="tv-btn-primary mt-2">Reintentar</button>
                          }
                        </div>
                      }
                    </div>
                  }

                  @case ('cash') {
                    <div class="flex flex-col items-center rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-teal-50 p-5 text-center">
                      <span class="icon-tile icon-tile-lg icon-tile-emerald mb-3">
                        <app-icon name="banknote" [size]="26" />
                      </span>
                      <h3 class="text-xs font-black uppercase tracking-widest text-emerald-900">Pago en Efectivo</h3>
                      <p class="mt-2 text-xs font-medium leading-relaxed text-emerald-700">
                        Entrega tu abono directamente con {{ t.businessName || 'tu vendedora' }} en los días acordados.
                      </p>
                    </div>
                  }
                }
              </section>

              <!-- ══ INVITACIÓN NENI'S APP + MIS COMPRAS ══ -->
              <section class="rounded-[2rem] border-2 border-white bg-gradient-to-br from-pink-500 via-rose-500 to-purple-600 p-5 text-white shadow-xl">
                <span class="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-[9px] font-black uppercase tracking-widest">
                  <app-icon name="sparkles" [size]="11" />
                  <span>Neni's App</span>
                </span>
                <h3 class="tv-heading mt-2 text-lg font-black leading-tight">Lleva todas tus tandas y compras en un solo lugar</h3>
                <p class="mt-1 text-xs font-medium leading-relaxed text-pink-50">
                  Agrega Neni's App a tu pantalla de inicio para consultar tus pedidos y tandas de todas tus vendedoras y activar notificaciones.
                </p>
                <a routerLink="/mis-compras"
                   class="mt-3.5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 text-xs font-black text-pink-800 shadow-md">
                  <app-icon name="shopping-bag" [size]="15" />
                  <span>Ver mis compras y tandas</span>
                  <app-icon name="arrow-right" [size]="15" />
                </a>
              </section>

              <!-- Políticas -->
              <section class="rounded-3xl border border-pink-200/70 bg-white/75 p-5 text-center">
                <h3 class="inline-flex items-center justify-center gap-1.5 text-xs font-black uppercase tracking-widest text-pink-700">
                  <app-icon name="flower" [size]="14" />
                  <span>Políticas de Tanda</span>
                </h3>
                <p class="mt-2 text-xs font-medium leading-relaxed text-pink-900/80">
                  Entregas los <strong class="text-pink-700">Domingos</strong> a la ganadora de la semana. ¡Ahorrar juntas es más divertido!
                </p>
              </section>
            </div>
          }

          @if (activeTab() === 'transparency') {
            <section class="space-y-4" aria-label="Transparencia de pagos del grupo">
              <h2 class="tv-heading flex items-center justify-center gap-2 text-center text-lg font-black text-pink-950">
                <app-icon name="gem" [size]="18" class="text-pink-600" />
                <span>Transparencia de Pagos</span>
              </h2>

              <div class="tv-card space-y-6 p-5 sm:p-6">
                @for (p of t.participants; track p.assignedTurn) {
                  <div class="flex gap-4">
                    <div class="flex w-9 flex-col items-center">
                      <div class="flex h-9 w-9 items-center justify-center rounded-xl text-xs font-black shadow-sm"
                           [ngClass]="p.assignedTurn === displayCurrentWeek() ? 'bg-pink-600 text-white scale-105' : 'border border-pink-200 bg-white text-pink-700'">
                        {{ p.assignedTurn }}
                      </div>
                      @if (!$last) {
                        <div class="my-2 w-0.5 flex-1 rounded-full bg-pink-100"></div>
                      }
                    </div>

                    <div class="min-w-0 flex-1 pt-0.5">
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                          <p class="truncate text-sm font-black text-pink-950">{{ p.name }}</p>
                          <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-pink-500">
                            @if (p.variant) {
                              <span class="uppercase">{{ p.variant }} ·</span>
                            }
                            @if (p.items && p.items.length > 0) {
                              <span class="inline-flex items-center gap-1 text-purple-600">
                                <app-icon name="shopping-bag" [size]="11" />
                                <span>{{ p.items.length }} art. ·</span>
                              </span>
                            }
                            <span class="inline-flex items-center gap-1">
                              <app-icon name="calendar" [size]="11" />
                              <span>{{ getDeliveryDate(t.startDate, p.assignedTurn) | date:'EEE d MMM' : '' : 'es-MX' | uppercase }}</span>
                            </span>
                          </div>
                        </div>

                        <div class="flex shrink-0 items-center gap-2">
                          <div class="flex flex-col items-end gap-0.5">
                            <div class="flex max-w-[120px] flex-wrap justify-end gap-1">
                              @for (week of weeksArray(); track week) {
                                <app-icon name="heart"
                                          [size]="12"
                                          [filled]="p.paidWeeks.includes(week)"
                                          [class]="p.paidWeeks.includes(week) ? 'text-pink-500' : 'text-pink-200'"
                                          [label]="'Semana ' + week" />
                              }
                            </div>
                            <span class="text-[9px] font-black uppercase text-pink-600">
                              {{ p.paidWeeks.length }}/{{ t.totalWeeks }} abonos
                            </span>
                          </div>

                          @if (p.assignedTurn <= displayCurrentWeek()) {
                            <div class="flex h-9 w-9 flex-col items-center justify-center rounded-xl text-white"
                                 [ngClass]="p.isDelivered ? 'bg-gradient-to-br from-emerald-400 to-teal-500' : 'bg-pink-200 text-pink-700'">
                              <app-icon [name]="p.isDelivered ? 'gift' : 'map-pin'" [size]="13" />
                              <span class="text-[6px] font-black uppercase">{{ p.isDelivered ? 'LISTO' : 'RUTA' }}</span>
                            </div>
                          }
                        </div>
                      </div>

                      <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-pink-100">
                        <div class="h-full rounded-full bg-gradient-to-r from-pink-400 to-rose-500 transition-all duration-500"
                             [style.width.%]="(p.paidWeeks.length / t.totalWeeks) * 100"></div>
                      </div>
                    </div>
                  </div>
                }
              </div>
            </section>
          }
        }
      </div>

      @if (toastVisible()) {
        <div class="tv-toast" role="status">
          <app-icon name="sparkles" [size]="15" class="text-pink-300" />
          <span>{{ toastMessage() }}</span>
        </div>
      }
    </div>
  `,
})
export class TandaViewComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private tandaService = inject(TandaService);
  private api = inject(ApiService);

  tanda = signal<TandaViewDto | null>(null);
  loading = signal(true);
  error = signal(false);
  accessToken = '';

  activeTab = signal<'summary' | 'transparency'>('summary');
  paymentTab = signal<'transfer' | 'cash' | 'card'>('transfer');

  // Proof upload state
  selectedParticipantId = signal<string | null>(null);
  selectedProofWeek = signal<number>(1);
  proofFile = signal<File | null>(null);
  proofFileName = signal('');
  proofPreviewUrl = signal<string | null>(null);
  proofUploading = signal(false);
  proofError = signal('');
  showProofHistory = signal(false);

  // Mercado Pago state
  private mp: unknown;
  private cardFormInstance: MpCardFormInstance | null = null;
  mpSdkLoaded = signal(false);
  mpProcessing = signal(false);
  mpFetching = signal(false);
  mpResult = signal<{ status: string; message: string } | null>(null);

  toastVisible = signal(false);
  toastMessage = signal('');
  private toastTimeout?: ReturnType<typeof setTimeout>;

  displayCurrentWeek = computed(() => {
    const t = this.tanda();
    if (!t) return 1;
    return Math.min(t.totalWeeks, Math.max(1, t.currentWeek || 1));
  });

  progressOffset = computed(() => {
    const t = this.tanda();
    if (!t || t.totalWeeks <= 0) return 389.5;
    const ratio = Math.min(1, Math.max(0, this.displayCurrentWeek() / t.totalWeeks));
    return 389.5 - 389.5 * ratio;
  });

  activeWeeklyAmount = computed(() => {
    const t = this.tanda();
    if (!t) return 0;
    if (t.currentParticipant?.weeklyAmount) return t.currentParticipant.weeklyAmount;
    const selectedId = this.selectedParticipantId();
    const selected = selectedId ? t.participants.find(p => p.id === selectedId) : null;
    return selected?.weeklyAmount ?? t.weeklyAmount;
  });

  isWinnerThisWeek = computed(() => {
    const t = this.tanda();
    return !!t?.currentParticipant && t.currentParticipant.assignedTurn === this.displayCurrentWeek();
  });

  weeksArray = computed(() => {
    const t = this.tanda();
    if (!t) return [];
    return Array.from({ length: t.totalWeeks }, (_, i) => i + 1);
  });

  weekOptions = computed(() => {
    const t = this.tanda();
    const me = t?.currentParticipant;
    if (!t || !me) return [];

    const currentWeek = this.displayCurrentWeek();
    const options = [];
    for (let w = 1; w <= t.totalWeeks; w++) {
      const isPaid = me.paidWeeks?.includes(w) ?? false;
      const proof = me.paymentProofs?.find(p => p.weekNumber === w);
      const isPendingProof = proof?.status === 'Pending';
      const isRejectedProof = proof?.status === 'Rejected';

      let status: 'paid' | 'pending_review' | 'rejected' | 'current' | 'overdue' | 'future_advance';
      let label: string;
      let badge: string;
      let badgeClass: string;
      let icon: AppIconName;

      if (isPaid) {
        status = 'paid';
        label = `Semana ${w} · Pagada`;
        badge = 'Pagada';
        badgeClass = 'bg-emerald-100 text-emerald-800';
        icon = 'check-circle';
      } else if (isPendingProof) {
        status = 'pending_review';
        label = `Semana ${w} · En revisión`;
        badge = 'En revisión';
        badgeClass = 'bg-amber-100 text-amber-800';
        icon = 'clock';
      } else if (isRejectedProof) {
        status = 'rejected';
        label = `Semana ${w} · Foto rechazada (Reenviar)`;
        badge = 'Requiere foto';
        badgeClass = 'bg-rose-100 text-rose-800';
        icon = 'alert-circle';
      } else if (w === currentWeek) {
        status = 'current';
        label = `Semana ${w} · Abono de esta semana`;
        badge = 'Semana actual';
        badgeClass = 'bg-pink-100 text-pink-800';
        icon = 'star';
      } else if (w < currentWeek) {
        status = 'overdue';
        label = `Semana ${w} · Semana pendiente`;
        badge = 'Pendiente';
        badgeClass = 'bg-orange-100 text-orange-800';
        icon = 'alert-triangle';
      } else {
        status = 'future_advance';
        label = `Semana ${w} · Adelantar abono`;
        badge = 'Adelanto';
        badgeClass = 'bg-purple-100 text-purple-800';
        icon = 'rocket';
      }

      options.push({ week: w, status, label, badge, badgeClass, icon, proof });
    }
    return options;
  });

  selectedWeekStatus = computed(() => {
    const week = this.selectedProofWeek();
    const options = this.weekOptions();
    return options.find(o => o.week === week) ?? options[0] ?? null;
  });

  isAllWeeksPaid = computed(() => {
    const t = this.tanda();
    const me = t?.currentParticipant;
    if (!t || !me || t.totalWeeks <= 0) return false;
    for (let w = 1; w <= t.totalWeeks; w++) {
      if (!me.paidWeeks?.includes(w)) return false;
    }
    return true;
  });

  ngOnInit() {
    this.route.params.subscribe(params => {
      this.accessToken = params['token'];
      if (this.accessToken) this.loadTanda(this.accessToken);
    });
  }

  ngOnDestroy() {
    if (this.toastTimeout) clearTimeout(this.toastTimeout);
    this.revokePreviewUrl();
    this.unmountCardForm();
  }

  loadTanda(token: string) {
    this.loading.set(true);
    this.tandaService.getPublicTanda(token).subscribe({
      next: data => {
        this.tanda.set(data);
        this.selectedParticipantId.set(data.currentParticipant?.id ?? null);
        this.clearSelectedProof();
        if (data.currentParticipant) {
          this.autoSelectBestWeek(data.currentParticipant, data.currentWeek, data.totalWeeks);
        }
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set(true);
      },
    });
  }

  private autoSelectBestWeek(participant: TandaParticipantPublicViewDto, currentWeek: number, totalWeeks: number) {
    const clamped = Math.min(totalWeeks, Math.max(1, currentWeek || 1));
    const isCurrentPaid = participant.paidWeeks?.includes(clamped) ?? false;
    const hasPendingCurrent = participant.paymentProofs?.some(p => p.weekNumber === clamped && p.status === 'Pending') ?? false;
    if (!isCurrentPaid && !hasPendingCurrent) {
      this.selectedProofWeek.set(clamped);
      return;
    }

    for (let w = 1; w <= totalWeeks; w++) {
      const isPaid = participant.paidWeeks?.includes(w) ?? false;
      const hasPending = participant.paymentProofs?.some(p => p.weekNumber === w && p.status === 'Pending') ?? false;
      if (!isPaid && !hasPending) {
        this.selectedProofWeek.set(w);
        return;
      }
    }

    this.selectedProofWeek.set(clamped);
  }

  selectWeekForProof(week: number | string) {
    const num = typeof week === 'string' ? parseInt(week, 10) : week;
    if (!Number.isNaN(num)) {
      this.selectedProofWeek.set(num);
      this.clearSelectedProof();
    }
  }

  onProofSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.proofError.set('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.clearSelectedProof();
      this.proofError.set('Selecciona una imagen JPG, PNG o WEBP.');
      return;
    }
    if (file.size > 8_000_000) {
      this.clearSelectedProof();
      this.proofError.set('La imagen no puede superar 8 MB.');
      return;
    }
    this.revokePreviewUrl();
    this.proofFile.set(file);
    this.proofFileName.set(file.name);
    this.proofPreviewUrl.set(URL.createObjectURL(file));
  }

  clearSelectedProof() {
    this.revokePreviewUrl();
    this.proofFile.set(null);
    this.proofFileName.set('');
    this.proofError.set('');
  }

  private revokePreviewUrl() {
    const url = this.proofPreviewUrl();
    if (url) {
      URL.revokeObjectURL(url);
      this.proofPreviewUrl.set(null);
    }
  }

  submitPaymentProof() {
    const tanda = this.tanda();
    const participant = tanda?.currentParticipant;
    const file = this.proofFile();
    const week = this.selectedProofWeek();
    if (!tanda || !participant || !file || this.proofUploading()) return;

    this.proofUploading.set(true);
    this.proofError.set('');
    this.tandaService.uploadTandaPaymentProof(this.accessToken, week, participant.weeklyAmount, file).subscribe({
      next: result => {
        this.proofUploading.set(false);
        this.clearSelectedProof();
        this.showToast(result.message || 'Comprobante enviado correctamente.');
        this.loadTanda(this.accessToken);
      },
      error: err => {
        this.proofUploading.set(false);
        this.proofError.set(err.error?.message || 'No se pudo enviar el comprobante. Intenta nuevamente.');
      },
    });
  }

  setPaymentTab(tab: 'transfer' | 'cash' | 'card') {
    if (this.paymentTab() === 'card' && tab !== 'card') {
      this.unmountCardForm();
      this.mpResult.set(null);
    }
    this.paymentTab.set(tab);
    if (tab === 'card') {
      this.onCardTabSelected();
    }
  }

  private loadMpScript(): Promise<void> {
    return new Promise((resolve, reject) => {
      if ((window as unknown as { MercadoPago?: unknown }).MercadoPago) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://sdk.mercadopago.com/js/v2';
      script.crossOrigin = 'anonymous';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('No se pudo cargar Mercado Pago'));
      document.body.appendChild(script);
    });
  }

  private async onCardTabSelected() {
    const publicKey = this.tanda()?.mercadoPagoPublicKey;
    if (!publicKey) {
      this.paymentTab.set('transfer');
      this.showToast('Esta tienda no tiene pagos con tarjeta configurados.');
      return;
    }

    if (!this.mpSdkLoaded()) {
      try {
        await this.loadMpScript();
        const MpCtor = (window as unknown as { MercadoPago?: new (k: string, o: object) => unknown }).MercadoPago;
        if (!MpCtor) throw new Error('MercadoPago unavailable');
        this.mp = new MpCtor(publicKey, { locale: 'es-MX' });
        this.mpSdkLoaded.set(true);
      } catch {
        this.showToast('Error al cargar pagos con tarjeta');
        return;
      }
    }

    setTimeout(() => this.mountCardForm(), 200);
  }

  private mountCardForm() {
    if (!this.mp || this.cardFormInstance) return;
    const formEl = document.getElementById('mp-card-form');
    if (!formEl) return;

    try {
      const mpApi = this.mp as { cardForm: (cfg: unknown) => MpCardFormInstance };
      this.cardFormInstance = mpApi.cardForm({
        amount: String(this.activeWeeklyAmount() || '0'),
        iframe: true,
        form: {
          id: 'mp-card-form',
          cardNumber: { id: 'mp-cardNumber', placeholder: 'Número de tarjeta' },
          expirationDate: { id: 'mp-expirationDate', placeholder: 'MM/AA' },
          securityCode: { id: 'mp-securityCode', placeholder: 'CVV' },
          cardholderName: { id: 'mp-cardholderName', placeholder: 'Nombre en tarjeta' },
          issuer: { id: 'mp-issuer' },
          installments: { id: 'mp-installments' },
          cardholderEmail: { id: 'mp-cardholderEmail' },
        },
        callbacks: {
          onSubmit: (event: Event) => {
            event.preventDefault();
            this.submitCardPayment();
          },
          onFetching: () => {
            this.mpFetching.set(true);
            setTimeout(() => this.mpFetching.set(false), 1800);
          },
        },
      });
    } catch {
      this.showToast('No se pudo iniciar el formulario de tarjeta.');
    }
  }

  private unmountCardForm() {
    if (this.cardFormInstance) {
      this.cardFormInstance.unmount();
      this.cardFormInstance = null;
    }
  }

  private submitCardPayment() {
    const participantId = this.selectedParticipantId();
    const t = this.tanda();
    if (!participantId || !t || !this.cardFormInstance) return;

    const data = this.cardFormInstance.getCardFormData();
    if (!data.token || !data.paymentMethodId) {
      this.showToast('Completa los datos de tu tarjeta');
      return;
    }

    this.mpProcessing.set(true);
    const targetWeek = t.currentParticipant ? this.selectedProofWeek() : this.displayCurrentWeek();

    this.api.publicTandaCardPayment(this.accessToken, {
      participantId,
      weekNumber: targetWeek,
      cardToken: data.token,
      paymentMethodId: data.paymentMethodId,
    }).subscribe({
      next: res => {
        this.mpProcessing.set(false);
        this.mpResult.set({ status: res.status, message: 'Pago aprobado' });
        if (res.status === 'approved') {
          this.showToast('¡Pago realizado con éxito!');
          this.loadTanda(this.accessToken);
        }
        this.unmountCardForm();
      },
      error: err => {
        this.mpProcessing.set(false);
        this.mpResult.set({ status: 'error', message: err.error?.message || 'Error al procesar el pago' });
      },
    });
  }

  retryCardPayment() {
    this.mpResult.set(null);
    setTimeout(() => this.mountCardForm(), 150);
  }

  copyText(val: string) {
    if (!navigator.clipboard?.writeText) {
      this.showToast('Mantén presionado el número para copiarlo.');
      return;
    }
    navigator.clipboard.writeText(val)
      .then(() => this.showToast('Copiado al portapapeles.'))
      .catch(() => this.showToast('Mantén presionado el número para copiarlo.'));
  }

  payoutNumberLabel(account: PublicPayoutAccountDto): string {
    switch (account.kind) {
      case 'clabe': return 'CLABE interbancaria';
      case 'debitCard': return 'Número de tarjeta';
      case 'phone': return 'Celular SPEI';
      default: return 'Número de cuenta';
    }
  }

  formatPayoutAccountNumber(account: PublicPayoutAccountDto): string {
    const digits = account.accountNumber.replace(/\D/g, '');
    if (account.kind === 'phone' && digits.length === 10) {
      return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
    }
    return digits.replace(/(.{4})/g, '$1 ').trim();
  }

  showToast(msg: string) {
    this.toastMessage.set(msg);
    this.toastVisible.set(true);
    if (this.toastTimeout) clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(() => this.toastVisible.set(false), 3200);
  }

  getDeliveryDate(startDate: string, turn: number): Date {
    if (!startDate) return new Date();
    const [year, month, day] = startDate.split('T')[0].split('-').map(n => parseInt(n, 10));
    const date = new Date(year, month - 1, day, 12, 0, 0);
    const daysToSunday = (7 - date.getDay()) % 7;
    date.setDate(date.getDate() + daysToSunday + (turn - 1) * 7);
    return date;
  }
}
