import { Component, inject, signal, OnInit, computed } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { ToastService } from '../../../core/services/toast.service';
import { SupplierDto, InvestmentDto, CreateInvestmentRequest } from '../../../core/models';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';

@Component({
  selector: 'app-suppliers',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe, DatePipe, AppIconComponent],
  template: `
    <div class="page-shell relative min-w-0">

      <!-- ═══ HEADER ═══ -->
      <header class="page-header mb-4 animate-slide-down">
        <div class="page-title-group">
          <div class="icon-tile">
            <app-icon name="building" [size]="22" />
          </div>
          <div class="min-w-0">
            <p class="page-eyebrow">Compras e Inversiones</p>
            <h1 class="page-title">Proveedores</h1>
            <p class="page-subtitle">Gestiona tus compras e inversiones con control total</p>
          </div>
        </div>
        <button type="button" class="btn-coquette btn-pink shadow-lg shadow-pink-200/50" (click)="showForm.set(true); resetForm()">
          <app-icon name="plus" [size]="16" />
          <span>Nuevo Proveedor</span>
        </button>
      </header>

      <!-- ═══ LOADING ═══ -->
      @if (loading()) {
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          @for (i of [1,2,3,4,5,6]; track i) {
            <div class="card-coquette h-32 shimmer rounded-3xl border-none"></div>
          }
        </div>
      } @else {
        <!-- ═══ SUPPLIERS GRID ═══ -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          @for (s of suppliers(); track s.id; let i = $index) {
            <div class="card-coquette group p-6 hover:scale-[1.01] transition-all duration-300 animate-slide-up border-pink-100/70 overflow-hidden relative"
                 [style.animation-delay]="(i * 50) + 'ms'" style="opacity:0">

              <!-- Glint Effect -->
              <div class="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>

              <div class="relative z-10">
                <div class="flex items-start justify-between mb-4">
                  <div class="icon-tile text-xl font-black group-hover:rotate-6 transition-transform">
                    {{ s.name.charAt(0).toUpperCase() }}
                  </div>
                  <div class="flex gap-1">
                    <button type="button" class="w-11 h-11 min-w-11 min-h-11 rounded-full hover:bg-pink-100 text-pink-500 transition-colors flex items-center justify-center"
                            (click)="editSupplier(s); $event.stopPropagation()" title="Editar" aria-label="Editar proveedor">
                      <app-icon name="edit" [size]="16" />
                    </button>
                    <button type="button" class="w-11 h-11 min-w-11 min-h-11 rounded-full hover:bg-rose-50 text-rose-400 hover:text-rose-600 transition-colors flex items-center justify-center"
                            (click)="deleteSupplier(s.id); $event.stopPropagation()" title="Eliminar" aria-label="Eliminar proveedor">
                      <app-icon name="trash" [size]="16" />
                    </button>
                  </div>
                </div>

                <div class="cursor-pointer" (click)="openDetails(s)">
                  <h3 class="text-xl font-black text-pink-900 leading-tight mb-1.5">{{ s.name }}</h3>
                  <div class="space-y-1">
                    @if (s.contactName) {
                      <p class="text-sm text-pink-700 font-semibold flex items-center gap-1.5">
                        <app-icon name="user" [size]="14" class="text-pink-400" />
                        <span>{{ s.contactName }}</span>
                      </p>
                    }
                    @if (s.phone) {
                      <p class="text-xs text-pink-500 font-medium flex items-center gap-1.5">
                        <app-icon name="phone" [size]="13" class="text-pink-400" />
                        <span>{{ s.phone }}</span>
                      </p>
                    }
                  </div>

                  <div class="mt-4 pt-4 border-t border-pink-100/70 flex items-center justify-between">
                    <div>
                      <p class="text-xs text-pink-400 font-bold uppercase tracking-wider">Invertido</p>
                      <p class="text-lg font-black text-pink-700">{{ s.totalInvested | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
                    </div>
                    <div class="text-pink-400 group-hover:translate-x-1 transition-transform">
                      <app-icon name="arrow-right" [size]="18" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          } @empty {
            <div class="col-span-full card-coquette p-14 text-center animate-bounce-in border-dashed border-2">
              <div class="icon-tile icon-tile-lg mx-auto mb-4">
                <app-icon name="package" [size]="28" />
              </div>
              <h3 class="text-xl font-black text-pink-900">No hay proveedores registrados</h3>
              <p class="text-pink-500 mb-6 mt-1 font-medium">Comienza registrando tu primer proveedor.</p>
              <button type="button" class="btn-coquette btn-pink mx-auto" (click)="showForm.set(true); resetForm()">
                <app-icon name="plus" [size]="16" />
                <span>Registrar Ahora</span>
              </button>
            </div>
          }
        </div>
      }

      <!-- ═══ SUPPLIER DRAWER (DETAILS & INVESTMENTS) ═══ -->
      @if (selectedSupplier()) {
        <div class="fixed inset-0 z-50 flex justify-end pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
          <div class="absolute inset-0 bg-pink-900/20 backdrop-blur-sm animate-fade-in" (click)="closeDetails()"></div>

          <div class="relative w-full max-w-lg min-w-0 bg-white h-full shadow-2xl flex flex-col animate-slide-right overflow-hidden rounded-none sm:rounded-l-[40px]">

            <!-- Drawer Header -->
            <div class="p-5 sm:p-8 pb-5 sm:pb-6 border-b border-pink-100 relative">
              <button type="button" class="absolute top-3 right-3 sm:top-6 sm:right-6 flex h-11 w-11 items-center justify-center rounded-full bg-pink-50 text-pink-500 hover:bg-pink-100 hover:text-pink-700 transition-colors"
                      aria-label="Cerrar proveedor" (click)="closeDetails()">
                <app-icon name="x" [size]="20" />
              </button>

              <div class="flex items-center gap-4 mb-4 pr-12">
                <div class="w-16 h-16 bg-pink-500 text-white rounded-[24px] flex items-center justify-center text-3xl font-black shadow-lg shadow-pink-200 shrink-0">
                  {{ selectedSupplier()!.name.charAt(0).toUpperCase() }}
                </div>
                <div class="min-w-0">
                  <h2 class="text-2xl font-black text-pink-900 leading-tight truncate">{{ selectedSupplier()!.name }}</h2>
                  <span class="inline-flex items-center gap-1.5 text-xs font-black text-pink-500 uppercase tracking-[2px] mt-0.5">
                    <app-icon name="building" [size]="12" />
                    <span>Proveedor Oficial</span>
                  </span>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-4 mt-6">
                <div class="bg-pink-50/60 p-4 rounded-3xl border border-pink-100/70">
                  <p class="text-[10px] uppercase font-black text-pink-500 tracking-wider mb-1">Inversión Total</p>
                  <p class="text-2xl font-black text-pink-700">{{ totalInvestedInDrawer() | currency:'MXN':'symbol-narrow':'1.0-0' }}</p>
                </div>
                <div class="bg-pink-50/60 p-4 rounded-3xl border border-pink-100/70">
                  <p class="text-[10px] uppercase font-black text-pink-500 tracking-wider mb-1">Contacto</p>
                  <p class="text-sm font-bold text-pink-900 truncate">{{ selectedSupplier()!.contactName || 'Sin asignar' }}</p>
                </div>
              </div>
            </div>

            <!-- Drawer Content -->
            <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-8 pt-5 sm:pt-6 space-y-8 custom-scrollbar">

              <!-- Add Investment Section -->
              <div class="space-y-4">
                <h3 class="text-lg font-black text-pink-900 flex items-center gap-2.5">
                  <span class="icon-tile icon-tile-sm">
                    <app-icon name="coins" [size]="16" />
                  </span>
                  <span>Nueva Inversión</span>
                </h3>

                <div class="bg-pink-50/35 p-5 sm:p-6 rounded-[28px] border border-pink-100/70 space-y-4">
                  <div class="grid grid-cols-2 gap-3">
                    <div class="space-y-1">
                      <label class="text-[10px] font-black text-pink-500 uppercase ml-2">Monto</label>
                      <input type="number" class="input-coquette bg-white" [(ngModel)]="newInv.amount" placeholder="0.00" />
                    </div>
                    <div class="space-y-1">
                      <label class="text-[10px] font-black text-pink-500 uppercase ml-2">Moneda</label>
                      <select class="input-coquette bg-white" [(ngModel)]="newInv.currency">
                        <option value="MXN">MXN</option>
                        <option value="USD">USD</option>
                      </select>
                    </div>
                  </div>

                  @if (newInv.currency === 'USD') {
                    <div class="space-y-1 animate-slide-down">
                      <label class="text-[10px] font-black text-pink-500 uppercase ml-2">Tipo de Cambio ({{ exchangeRateLabel }})</label>
                      <input type="number" class="input-coquette bg-white" [(ngModel)]="newInv.exchangeRate" placeholder="Ej. 18.50" />
                    </div>
                  }

                  <div class="grid grid-cols-2 gap-3">
                    <div class="space-y-1">
                      <label class="text-[10px] font-black text-pink-500 uppercase ml-2">Fecha</label>
                      <input type="date" class="input-coquette bg-white" [(ngModel)]="newInv.date" />
                    </div>
                  </div>

                  <div class="space-y-1">
                    <label class="text-[10px] font-black text-pink-500 uppercase ml-2">Notas</label>
                    <input class="input-coquette bg-white" [(ngModel)]="newInv.notes" placeholder="¿Qué compraste? (Opcional)" />
                  </div>

                  <button type="button" class="btn-coquette btn-pink w-full justify-center h-12 text-sm font-black shadow-lg shadow-pink-200"
                          (click)="addInvestment(selectedSupplier()!.id)" [disabled]="submittingInv()">
                    @if (submittingInv()) {
                      <app-icon name="clock" [size]="16" class="animate-spin" />
                    } @else {
                      <app-icon name="coins" [size]="16" />
                    }
                    <span>Registrar Inversión</span>
                  </button>
                </div>
              </div>

              <!-- History Section -->
              <div class="space-y-4">
                <h3 class="text-lg font-black text-pink-900 flex items-center gap-2.5">
                  <span class="icon-tile icon-tile-sm icon-tile-violet">
                    <app-icon name="bar-chart" [size]="16" />
                  </span>
                  <span>Historial de Compras</span>
                </h3>

                @if (loadingInvestments()) {
                  <div class="space-y-3">
                    @for (i of [1,2,3]; track i) { <div class="shimmer h-20 rounded-3xl"></div> }
                  </div>
                } @else {
                  <div class="space-y-3">
                    @for (inv of investments(); track inv.id; let idx = $index) {
                      <div class="group flex items-center gap-4 p-4 hover:bg-pink-50/50 rounded-[24px] border border-pink-100/70 transition-all animate-slide-up"
                           [style.animation-delay]="(idx * 30) + 'ms'">
                        <div class="w-12 h-12 bg-white rounded-2xl border border-pink-100 flex flex-col items-center justify-center shadow-sm shrink-0">
                          <span class="text-[10px] font-black text-pink-400 uppercase">{{ inv.date | date:'MMM' }}</span>
                          <span class="text-lg font-black text-pink-900 leading-none">{{ inv.date | date:'dd' }}</span>
                        </div>
                        <div class="min-w-0 flex-1">
                          <div class="flex items-center gap-2">
                            <p class="font-black text-pink-900">{{ inv.amount | currency:(inv.currency || 'MXN'):'symbol-narrow' }}</p>
                            @if (inv.currency === 'USD') {
                              <span class="text-[10px] font-black bg-pink-100 text-pink-600 px-2 py-0.5 rounded-full">USD</span>
                            }
                          </div>
                          @if (inv.currency !== 'MXN') {
                            <p class="text-[10px] font-bold text-pink-500">≈ {{ inv.totalMXN | currency:'MXN':'symbol-narrow' }} (TC: {{ inv.exchangeRate }})</p>
                          }
                          <p class="text-xs text-pink-500 italic truncate">{{ inv.notes || 'Sin descripción' }}</p>
                        </div>
                        <div class="text-right flex flex-col items-end gap-1">
                          <button type="button" class="flex min-h-11 min-w-11 items-center justify-center rounded-xl opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 text-rose-400 hover:bg-rose-50 hover:text-rose-600 transition-all p-2"
                                  (click)="deleteInvestment(selectedSupplier()!.id, inv.id)" aria-label="Eliminar inversión">
                            <app-icon name="trash" [size]="15" />
                          </button>
                        </div>
                      </div>
                    } @empty {
                      <div class="py-12 text-center">
                        <p class="text-pink-400 font-medium">No se han registrado inversiones aún.</p>
                      </div>
                    }
                  </div>
                }
              </div>
            </div>
          </div>
        </div>
      }

      <!-- Supplier Form Modal -->
      @if (showForm()) {
        <div class="overlay backdrop-blur-md" (click)="showForm.set(false)"></div>
        <div class="modal-container z-[60]">
          <div class="card-coquette w-full max-w-md max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-2rem)] overflow-y-auto overflow-x-hidden overscroll-contain p-5 sm:p-8 animate-scale-in border-none shadow-2xl relative">

            <!-- Modal Header Decorations -->
            <div class="absolute -top-10 -right-10 w-32 h-32 bg-pink-50 rounded-full blur-3xl opacity-50"></div>
            <div class="absolute -bottom-10 -left-10 w-32 h-32 bg-pink-100 rounded-full blur-3xl opacity-50"></div>

            <div class="relative z-10">
              <div class="flex items-center gap-3 mb-2">
                <span class="icon-tile">
                  <app-icon [name]="editingId() ? 'edit' : 'building'" [size]="20" />
                </span>
                <div>
                  <h2 class="text-2xl font-black text-pink-900 leading-tight">
                    {{ editingId() ? 'Editar' : 'Nuevo' }} Proveedor
                  </h2>
                  <p class="text-pink-500 text-xs font-semibold">Completa los detalles del proveedor</p>
                </div>
              </div>

              <div class="space-y-4 mt-6">
                <div class="space-y-1.5">
                  <label class="label-coquette ml-1">Nombre Comercial</label>
                  <input class="input-coquette h-12 shadow-sm focus:shadow-pink-100" [(ngModel)]="form.name" placeholder="Ej. Shein, Liverpool, etc." />
                </div>
                <div class="space-y-1.5">
                  <label class="label-coquette ml-1">Contacto Personal</label>
                  <input class="input-coquette h-12 shadow-sm focus:shadow-pink-100" [(ngModel)]="form.contactName" placeholder="Nombre de la persona" />
                </div>
                <div class="space-y-1.5">
                  <label class="label-coquette ml-1">Teléfono de Contacto</label>
                  <input class="input-coquette h-12 shadow-sm focus:shadow-pink-100" [(ngModel)]="form.phone" placeholder="Ej. 81 1234 5678" />
                </div>
                <div class="space-y-1.5">
                  <label class="label-coquette ml-1">Notas Extra</label>
                  <textarea class="input-coquette min-h-[100px] py-3 shadow-sm focus:shadow-pink-100" [(ngModel)]="form.notes" placeholder="Cualquier detalle relevante..."></textarea>
                </div>

                <div class="flex flex-col sm:flex-row gap-3 sm:gap-4 pt-4">
                  <button type="button" class="btn-coquette btn-outline-pink flex-1 h-12 font-black" (click)="showForm.set(false)">Cancelar</button>
                  <button type="button" class="btn-coquette btn-pink flex-1 h-12 font-black shadow-lg shadow-pink-200/50" (click)="save()">
                    <app-icon name="save" [size]="16" />
                    <span>Guardar</span>
                  </button>
                </div>
              </div>
            </div>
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
  `]
})
export class SuppliersComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  suppliers = signal<SupplierDto[]>([]);
  investments = signal<InvestmentDto[]>([]);

  loading = signal(true);
  loadingInvestments = signal(false);
  showForm = signal(false);
  submittingInv = signal(false);

  editingId = signal<number | null>(null);
  selectedSupplier = signal<SupplierDto | null>(null);

  form = { name: '', contactName: '', phone: '', notes: '' };
  newInv = {
    amount: 0,
    currency: 'MXN',
    date: new Date().toISOString().split('T')[0],
    notes: '',
    exchangeRate: 17.50,
  };

  totalInvestedInDrawer = computed(() => {
    return this.investments().reduce((sum, inv) => sum + (inv.totalMXN || inv.amount), 0);
  });

  get exchangeRateLabel(): string {
    return this.newInv.currency === 'USD' ? 'USD → MXN' : '';
  }

  ngOnInit(): void {
    this.loadSuppliers();
  }

  loadSuppliers(): void {
    this.loading.set(true);
    this.api.getSuppliers().subscribe({
      next: (s) => { this.suppliers.set(s); this.loading.set(false); },
      error: () => { this.loading.set(false); this.toast.error('Error al cargar proveedores'); }
    });
  }

  openDetails(s: SupplierDto): void {
    this.selectedSupplier.set(s);
    this.loadInvestments(s.id);

    this.newInv = {
      amount: 0,
      currency: 'MXN',
      date: new Date().toISOString().split('T')[0],
      notes: '',
      exchangeRate: 17.50
    };
  }

  closeDetails(): void {
    this.selectedSupplier.set(null);
    this.investments.set([]);
  }

  loadInvestments(supplierId: number): void {
    this.loadingInvestments.set(true);
    this.api.getInvestments(supplierId).subscribe({
      next: (inv) => { this.investments.set(inv.sort((a, b) => b.id - a.id)); this.loadingInvestments.set(false); },
      error: () => { this.loadingInvestments.set(false); this.toast.error('Error al cargar inversiones'); }
    });
  }

  addInvestment(supplierId: number): void {
    if (!this.newInv.amount || this.newInv.amount <= 0) {
      this.toast.warning('Ingresa un monto válido');
      return;
    }

    this.submittingInv.set(true);
    const req: CreateInvestmentRequest = {
      amount: this.newInv.amount,
      date: this.newInv.date,
      notes: this.newInv.notes || undefined,
      currency: this.newInv.currency,
      exchangeRate: this.newInv.currency === 'USD' ? this.newInv.exchangeRate : undefined
    };

    this.api.addInvestment(supplierId, req).subscribe({
      next: () => {
        this.toast.success('¡Inversión registrada!');
        this.loadInvestments(supplierId);
        this.loadSuppliers();
        this.submittingInv.set(false);

        this.newInv.amount = 0;
        this.newInv.notes = '';
      },
      error: (err) => {
        this.submittingInv.set(false);
        this.toast.error(err.error?.message || 'Error al registrar inversión');
      }
    });
  }

  deleteInvestment(supplierId: number, investmentId: number): void {
    if (!confirm('¿Seguro que quieres eliminar esta inversión? Esta acción afectará el total del proveedor.')) return;
    this.api.deleteInvestment(supplierId, investmentId).subscribe({
      next: () => {
        this.toast.success('Inversión eliminada');
        this.loadInvestments(supplierId);
        this.loadSuppliers();
      },
      error: () => this.toast.error('Error al eliminar inversión')
    });
  }

  editSupplier(s: SupplierDto): void {
    this.editingId.set(s.id);
    this.form = { name: s.name, contactName: s.contactName || '', phone: s.phone || '', notes: s.notes || '' };
    this.showForm.set(true);
  }

  resetForm(): void {
    this.editingId.set(null);
    this.form = { name: '', contactName: '', phone: '', notes: '' };
  }

  save(): void {
    if (!this.form.name?.trim()) { this.toast.warning('El nombre es requerido'); return; }
    const obs = this.editingId()
      ? this.api.updateSupplier(this.editingId()!, this.form)
      : this.api.createSupplier(this.form);

    obs.subscribe({
      next: (saved) => {
        this.toast.success(this.editingId() ? 'Proveedor actualizado' : 'Proveedor creado');
        this.showForm.set(false);
        this.loadSuppliers();
        if (this.selectedSupplier()?.id === saved.id) {
          this.selectedSupplier.set(saved);
        }
      },
      error: () => this.toast.error('Error al guardar')
    });
  }

  deleteSupplier(id: number): void {
    if (!confirm('¿Eliminar este proveedor? Se perderán todas sus inversiones asociadas. Esta acción no se puede deshacer.')) return;
    this.api.deleteSupplier(id).subscribe({
      next: () => {
        this.toast.success('Proveedor eliminado');
        this.loadSuppliers();
        if (this.selectedSupplier()?.id === id) this.closeDetails();
      },
      error: () => this.toast.error('Error al eliminar')
    });
  }
}
