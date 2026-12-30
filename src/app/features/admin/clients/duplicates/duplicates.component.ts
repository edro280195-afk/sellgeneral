import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../../../core/services/api.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ClientDto, ClientMergeAuditDto, DuplicateSuggestionDto } from '../../../../core/models';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../../../shared/components/app-icon/app-icon.registry';

interface PairWithDetails {
    suggestion: DuplicateSuggestionDto;
    left?: ClientDto;
    right?: ClientDto;
}

@Component({
    selector: 'app-clients-duplicates',
    standalone: true,
    imports: [CommonModule, DatePipe, AppIconComponent],
    template: `
    <div class="page-shell min-w-0 p-4 lg:p-8">
      <div class="max-w-5xl mx-auto w-full space-y-6">
        <header class="page-header">
          <div class="page-title-group">
            <div class="icon-tile">
              <app-icon name="users" [size]="22" />
            </div>
            <div class="min-w-0">
              <p class="page-eyebrow">Limpieza de Directorio</p>
              <h1 class="page-title">Clientas duplicadas</h1>
              <p class="page-subtitle">
                Pares de clientas que probablemente son la misma persona. Revísalos y fusiónalos
                para que sus pedidos, puntos y alias queden bajo un solo perfil.
              </p>
            </div>
          </div>
        </header>

        @if (loading()) {
        <div class="card-coquette p-6 text-center text-pink-700 font-semibold">
          <span class="spinner inline-block mr-2 align-middle"></span> Buscando posibles duplicadas…
        </div>
        }

        @if (!loading() && suggestions().length === 0) {
        <div class="card-coquette p-10 text-center">
          <div class="icon-tile icon-tile-lg icon-tile-emerald mx-auto mb-3">
            <app-icon name="check-circle" [size]="28" />
          </div>
          <h3 class="text-xl font-black text-pink-900">¡Todo limpio!</h3>
          <p class="text-pink-700 mt-1.5 text-sm font-medium">No detectamos clientas duplicadas. Buen trabajo.</p>
        </div>
        }

        @if (!loading() && suggestions().length > 0) {
        <div class="space-y-4">
          @for (pair of pairsWithDetails(); track pair.suggestion.leftClientId + '-' + pair.suggestion.rightClientId) {
          <div class="card-coquette p-5">
            <div class="flex items-center gap-2 mb-3">
              <span class="badge inline-flex items-center gap-1.5"
                [class.badge-phone]="pair.suggestion.reason === 'same-phone'"
                [class.badge-name]="pair.suggestion.reason !== 'same-phone'">
                <app-icon [name]="reasonIcon(pair.suggestion.reason)" [size]="12" />
                <span>{{ reasonLabel(pair.suggestion.reason) }}</span>
              </span>
              <span class="text-xs font-semibold text-pink-600">confianza {{ percent(pair.suggestion.confidence) }}%</span>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-center">
              <!-- Left -->
              <div class="border border-pink-200/80 rounded-2xl p-3.5 bg-pink-50/40">
                <div class="font-bold text-pink-900">{{ pair.left?.name ?? pair.suggestion.leftName }}</div>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-pink-700 mt-1">
                  <span>{{ pair.suggestion.leftOrdersCount }} ped.</span>
                  @if (pair.left?.phone) {
                    <span class="inline-flex items-center gap-1">
                      <app-icon name="phone" [size]="12" />
                      {{ pair.left?.phone }}
                    </span>
                  }
                </div>
                @if (pair.left?.address) {
                <div class="flex items-center gap-1 text-xs text-pink-600 mt-1 truncate">
                  <app-icon name="map-pin" [size]="12" class="shrink-0" />
                  <span class="truncate">{{ pair.left?.address }}</span>
                </div>
                }
                <button type="button" class="mt-2 inline-flex items-center gap-1 text-xs font-bold text-pink-600 hover:underline" (click)="goToClient(pair.suggestion.leftClientId)">
                  <span>Ver perfil</span>
                  <app-icon name="arrow-right" [size]="12" />
                </button>
              </div>

              <div class="flex justify-center text-pink-400">
                <span class="icon-tile icon-tile-sm">
                  <app-icon name="arrow-left-right" [size]="16" />
                </span>
              </div>

              <!-- Right -->
              <div class="border border-pink-200/80 rounded-2xl p-3.5 bg-pink-50/40">
                <div class="font-bold text-pink-900">{{ pair.right?.name ?? pair.suggestion.rightName }}</div>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-pink-700 mt-1">
                  <span>{{ pair.suggestion.rightOrdersCount }} ped.</span>
                  @if (pair.right?.phone) {
                    <span class="inline-flex items-center gap-1">
                      <app-icon name="phone" [size]="12" />
                      {{ pair.right?.phone }}
                    </span>
                  }
                </div>
                @if (pair.right?.address) {
                <div class="flex items-center gap-1 text-xs text-pink-600 mt-1 truncate">
                  <app-icon name="map-pin" [size]="12" class="shrink-0" />
                  <span class="truncate">{{ pair.right?.address }}</span>
                </div>
                }
                <button type="button" class="mt-2 inline-flex items-center gap-1 text-xs font-bold text-pink-600 hover:underline" (click)="goToClient(pair.suggestion.rightClientId)">
                  <span>Ver perfil</span>
                  <app-icon name="arrow-right" [size]="12" />
                </button>
              </div>
            </div>

            <div class="mt-4 flex flex-wrap gap-2 items-center justify-end">
              <span class="text-xs font-semibold text-pink-700 mr-auto">¿Fusionar a cuál?</span>
              <button type="button" class="btn-coquette btn-outline-pink text-sm"
                [disabled]="merging() === pair.suggestion.leftClientId + '-' + pair.suggestion.rightClientId"
                (click)="merge(pair.suggestion.rightClientId, pair.suggestion.leftClientId, pair.right?.name ?? pair.suggestion.rightName, pair.left?.name ?? pair.suggestion.leftName)">
                <span>Quedarme con <strong>{{ pair.left?.name ?? pair.suggestion.leftName }}</strong></span>
              </button>
              <button type="button" class="btn-coquette btn-pink text-sm"
                [disabled]="merging() === pair.suggestion.leftClientId + '-' + pair.suggestion.rightClientId"
                (click)="merge(pair.suggestion.leftClientId, pair.suggestion.rightClientId, pair.left?.name ?? pair.suggestion.leftName, pair.right?.name ?? pair.suggestion.rightName)">
                <span>Quedarme con <strong>{{ pair.right?.name ?? pair.suggestion.rightName }}</strong></span>
              </button>
            </div>
          </div>
          }
        </div>
        }

        <!-- Historial de fusiones (colapsado por defecto) -->
        <div class="card-coquette p-5">
          <button type="button"
            class="w-full flex items-center justify-between text-left gap-3"
            (click)="toggleAudits()">
            <div class="flex items-center gap-3">
              <span class="icon-tile icon-tile-sm">
                <app-icon name="file-text" [size]="16" />
              </span>
              <div>
                <h2 class="text-lg font-black text-pink-900">Historial de fusiones</h2>
                <p class="text-xs font-medium text-pink-600 mt-0.5">
                  Fusiones automáticas y manuales recientes.
                </p>
              </div>
            </div>
            <span class="text-pink-500 shrink-0">
              <app-icon [name]="auditsExpanded() ? 'chevron-up' : 'chevron-down'" [size]="18" />
            </span>
          </button>

          @if (auditsExpanded()) {
          <div class="mt-4">
            @if (auditsLoading()) {
            <div class="text-center text-pink-700 text-sm py-4">
              <span class="spinner inline-block mr-2 align-middle"></span> Cargando historial…
            </div>
            } @else if (audits().length === 0) {
            <div class="text-center text-pink-600 text-sm py-4">
              Sin fusiones registradas todavía.
            </div>
            } @else {
            <ul class="divide-y divide-pink-100">
              @for (a of audits(); track a.id) {
              <li class="py-3 flex flex-col sm:flex-row sm:items-center gap-2">
                <div class="text-xs text-pink-600 sm:w-32 shrink-0">
                  {{ a.mergedAt | date:'short' }}
                </div>
                <div class="shrink-0">
                  @if (a.mode === 'Auto') {
                  <span class="audit-badge audit-badge-auto">
                    <app-icon name="sparkles" [size]="11" />
                    <span>Auto</span>
                  </span>
                  } @else {
                  <span class="audit-badge audit-badge-manual">
                    <app-icon name="edit" [size]="11" />
                    <span>Manual</span>
                  </span>
                  }
                </div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-1.5 text-sm text-pink-900 truncate">
                    <strong class="truncate">{{ a.sourceName }}</strong>
                    <app-icon name="arrow-right" [size]="13" class="shrink-0 text-pink-400" />
                    <strong class="truncate">{{ a.targetName }}</strong>
                  </div>
                  @if (a.reason) {
                  <div class="text-xs text-pink-500 mt-0.5 truncate">{{ a.reason }}</div>
                  }
                </div>
                <div class="text-xs font-semibold text-pink-700 shrink-0 sm:text-right">
                  {{ a.ordersMoved }} pedidos, {{ a.aliasesMoved }} alias movidos
                </div>
              </li>
              }
            </ul>
            }
          </div>
          }
        </div>
      </div>
    </div>
  `,
    styles: [`
    :host {
      display: block;
      font-family: var(--font-body, 'Quicksand', sans-serif);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .badge-phone { background: rgba(255, 182, 200, 0.3); color: #9d174d; }
    .badge-name { background: rgba(199, 119, 184, 0.2); color: #7a3d6a; }
    .audit-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      padding: 2px 10px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      white-space: nowrap;
    }
    .audit-badge-auto { background: rgba(199, 119, 184, 0.22); color: #7a3d6a; }
    .audit-badge-manual { background: rgba(255, 218, 230, 0.6); color: #9d174d; }
    .spinner {
      width: 16px; height: 16px;
      border: 2px solid rgba(255, 182, 200, 0.4);
      border-top-color: #db2777;
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  `]
})
export class ClientsDuplicatesComponent implements OnInit {
    private api = inject(ApiService);
    private toast = inject(ToastService);
    private router = inject(Router);

    loading = signal(true);
    suggestions = signal<DuplicateSuggestionDto[]>([]);
    clients = signal<ClientDto[]>([]);
    merging = signal<string | null>(null);

    // Historial de fusiones (colapsable, se carga la primera vez que se expande)
    auditsExpanded = signal(false);
    auditsLoaded = signal(false);
    auditsLoading = signal(false);
    audits = signal<ClientMergeAuditDto[]>([]);

    pairsWithDetails = computed<PairWithDetails[]>(() => {
        const byId = new Map(this.clients().map(c => [c.id, c]));
        return this.suggestions().map(s => ({
            suggestion: s,
            left: byId.get(s.leftClientId),
            right: byId.get(s.rightClientId),
        }));
    });

    ngOnInit() {
        this.load();
    }

    load() {
        this.loading.set(true);
        Promise.all([
            this.api.getDuplicateSuggestions(100).toPromise(),
            this.api.getClients().toPromise(),
        ]).then(([suggestions, clients]) => {
            this.suggestions.set(suggestions ?? []);
            this.clients.set(clients ?? []);
            this.loading.set(false);
        }).catch(() => {
            this.loading.set(false);
            this.toast.error('No se pudieron cargar las sugerencias');
        });
    }

    merge(targetId: number, sourceId: number, targetName: string, sourceName: string) {
        const pairKey = `${Math.min(targetId, sourceId)}-${Math.max(targetId, sourceId)}`;
        if (!confirm(`Fusionar "${sourceName}" dentro de "${targetName}". Los pedidos, puntos y alias se moverán al perfil de "${targetName}". ¿Confirmas?`)) {
            return;
        }
        this.merging.set(pairKey);
        this.api.mergeClients({ sourceId, targetId }).subscribe({
            next: () => {
                this.merging.set(null);
                this.toast.success(`Fusionada en ${targetName}`);
                this.load();
                if (this.auditsExpanded()) {
                    this.loadAudits();
                } else {
                    this.auditsLoaded.set(false);
                }
            },
            error: () => {
                this.merging.set(null);
                this.toast.error('Error al fusionar');
            }
        });
    }

    toggleAudits() {
        const next = !this.auditsExpanded();
        this.auditsExpanded.set(next);
        if (next && !this.auditsLoaded()) {
            this.loadAudits();
        }
    }

    loadAudits() {
        this.auditsLoading.set(true);
        this.api.getClientMergeAudits(50).subscribe({
            next: (rows) => {
                this.audits.set(rows ?? []);
                this.auditsLoaded.set(true);
                this.auditsLoading.set(false);
            },
            error: () => {
                this.auditsLoading.set(false);
                this.toast.error('No se pudo cargar el historial de fusiones');
            }
        });
    }

    goToClient(id: number) {
        this.router.navigate(['/admin/clients', id]);
    }

    reasonIcon(reason: string): AppIconName {
        switch (reason) {
            case 'same-phone': return 'phone';
            case 'similar-name': return 'type';
            case 'similar-address': return 'map-pin';
            default: return 'users';
        }
    }

    reasonLabel(reason: string): string {
        switch (reason) {
            case 'same-phone': return 'Mismo teléfono';
            case 'similar-name': return 'Nombre parecido';
            case 'similar-address': return 'Dirección parecida';
            default: return reason;
        }
    }

    percent(value: number): number {
        return Math.round(value * 100);
    }
}
