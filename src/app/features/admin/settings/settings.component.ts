import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CreatePayoutAccountRequest,
  PayoutAccountDto,
  PayoutAccountKind,
  UpdatePayoutAccountRequest,
} from '../../../core/models';
import { PayoutAccountsService } from '../../../core/services/payout-accounts.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../../shared/components/app-icon/app-icon.registry';

interface PayoutAccountKindOption {
  value: PayoutAccountKind;
  label: string;
  hint: string;
}

interface PayoutAccountForm {
  kind: PayoutAccountKind;
  holderName: string;
  bankName: string;
  alias: string;
  accountNumber: string;
  notes: string;
  isDefault: boolean;
}

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [FormsModule, AppIconComponent],
  template: `
    <main class="settings-page">
      <header class="settings-heading">
        <div class="settings-heading-icon icon-tile icon-tile-lg" aria-hidden="true">
          <app-icon name="settings" [size]="26" />
        </div>
        <div>
          <p class="settings-eyebrow">Tu tienda, a tu manera</p>
          <h1>Configuración</h1>
          <p class="settings-intro">Administra cómo te pagan tus clientas. Los cambios aparecen en tus enlaces de pedidos y tandas.</p>
        </div>
      </header>

      <section class="settings-section card-coquette" aria-labelledby="payment-settings-title">
        <div class="section-heading">
          <div>
            <p class="section-eyebrow">Cobros de tu tienda</p>
            <h2 id="payment-settings-title">Transferencias y depósitos</h2>
            <p>Agrega las CLABEs, cuentas o tarjetas de débito que quieras compartir. Cada tienda administra sus propios datos.</p>
          </div>
          @if (!showForm()) {
            <button type="button" class="add-account-button" (click)="startCreate()">
              <app-icon name="plus" [size]="16" /> Agregar cuenta
            </button>
          }
        </div>

        @if (notice()) {
          <div class="settings-notice" role="status" aria-live="polite">
            <app-icon name="check-circle" [size]="16" />
            <span>{{ notice() }}</span>
          </div>
        }
        @if (error()) {
          <div class="settings-error" role="alert">
            <app-icon name="alert-circle" [size]="16" />
            <span>{{ error() }}</span>
          </div>
        }

        @if (showForm()) {
          <form class="account-form" (ngSubmit)="saveAccount()">
            <div class="form-heading">
              <div>
                <h3>{{ editingId() ? 'Editar cuenta' : 'Agregar cuenta de pago' }}</h3>
                <p>Los números se guardan protegidos. En esta pantalla solo verás una versión enmascarada después de guardarlos.</p>
              </div>
              <button type="button" class="icon-button" aria-label="Cerrar formulario" (click)="cancelForm()">
                <app-icon name="x" [size]="18" />
              </button>
            </div>

            <div class="form-grid">
              <label class="field">
                <span>Tipo de cuenta <b aria-hidden="true">*</b></span>
                <select name="kind" [(ngModel)]="form.kind" (ngModelChange)="error.set('')" required>
                  @for (option of accountKinds; track option.value) {
                    <option [ngValue]="option.value">{{ option.label }}</option>
                  }
                </select>
                <small>{{ selectedKindHint() }}</small>
              </label>

              <label class="field">
                <span>Titular de la cuenta <b aria-hidden="true">*</b></span>
                <input name="holderName" [(ngModel)]="form.holderName" maxlength="120" autocomplete="name" required placeholder="Nombre como aparece en el banco" />
              </label>

              <label class="field">
                <span>Banco</span>
                <input name="bankName" [(ngModel)]="form.bankName" maxlength="80" autocomplete="off" placeholder="Ej. BBVA, Nu, Banorte" />
              </label>

              <label class="field">
                <span>Nombre para identificarla</span>
                <input name="alias" [(ngModel)]="form.alias" maxlength="80" autocomplete="off" placeholder="Ej. Cuenta principal, Depósitos OXXO" />
              </label>

              <label class="field field-wide">
                <span>{{ numberLabel() }} <b aria-hidden="true">{{ editingId() ? '' : '*' }}</b></span>
                <input name="accountNumber" [(ngModel)]="form.accountNumber" [required]="!editingId()" inputmode="numeric" autocomplete="off" maxlength="24" placeholder="{{ numberPlaceholder() }}" />
                @if (editingId()) {
                  <small>Por seguridad no mostramos el número guardado. Déjalo vacío para conservarlo o captura uno nuevo para reemplazarlo.</small>
                }
              </label>

              <label class="field field-wide">
                <span>Instrucciones para tus clientas</span>
                <textarea name="notes" [(ngModel)]="form.notes" maxlength="300" rows="3" placeholder="Ej. También acepto depósitos en tiendas de conveniencia. Después, envíame tu comprobante."></textarea>
              </label>
            </div>

            <label class="default-option">
              <input type="checkbox" name="isDefault" [(ngModel)]="form.isDefault" />
              <span><strong>Marcar como principal</strong><small>Se mostrará primero en los enlaces de pago.</small></span>
            </label>

            <div class="form-actions">
              <button type="button" class="secondary-button" (click)="cancelForm()" [disabled]="saving()">Cancelar</button>
              <button type="submit" class="save-button" [disabled]="saving()">
                <app-icon name="save" [size]="15" />
                {{ saving() ? 'Guardando…' : (editingId() ? 'Guardar cambios' : 'Guardar cuenta') }}
              </button>
            </div>
          </form>
        }

        @if (loading()) {
          <div class="empty-state" role="status">Cargando tus cuentas…</div>
        } @else if (!accounts().length && !showForm()) {
          <div class="empty-state empty-state--welcome">
            <div class="icon-tile icon-tile-lg" aria-hidden="true">
              <app-icon name="landmark" [size]="28" />
            </div>
            <h3>Aún no agregas cuentas de pago</h3>
            <p>Cuando guardes una, tus clientas podrán verla y copiar sus datos desde sus enlaces de pedidos y tandas.</p>
            <button type="button" class="add-account-button" (click)="startCreate()">
              <app-icon name="plus" [size]="16" /> Agregar mi primera cuenta
            </button>
          </div>
        } @else if (accounts().length) {
          <div class="account-grid" aria-label="Cuentas de pago guardadas">
            @for (account of accounts(); track account.id) {
              <article class="account-card" [class.account-card--default]="account.isDefault">
                <header class="account-card-heading">
                  <div class="account-kind-icon icon-tile icon-tile-sm" aria-hidden="true">
                    <app-icon [name]="kindIcon(account.kind)" [size]="19" />
                  </div>
                  <div class="account-title">
                    <h3>{{ account.alias || account.kindLabel }}</h3>
                    <p>{{ account.bankName || account.kindLabel }}</p>
                  </div>
                  @if (account.isDefault) {
                    <span class="default-badge">
                      <app-icon name="star" [size]="11" [filled]="true" /> Principal
                    </span>
                  }
                </header>

                <div class="account-number-block">
                  <span>{{ numberLabelFor(account.kind) }}</span>
                  <strong>{{ account.maskedNumber }}</strong>
                </div>
                <p class="account-holder">A nombre de <strong>{{ account.holderName }}</strong></p>
                @if (account.notes) {
                  <p class="account-notes">{{ account.notes }}</p>
                }

                @if (confirmDeleteId() === account.id) {
                  <div class="delete-confirmation" role="group" [attr.aria-label]="'Confirmar eliminación de ' + (account.alias || account.kindLabel)">
                    <span>¿Dejar de mostrar esta cuenta en los enlaces?</span>
                    <button type="button" class="delete-button" (click)="deleteAccount(account)" [disabled]="saving()">Sí, quitar</button>
                    <button type="button" class="quiet-button" (click)="confirmDeleteId.set(null)">Conservar</button>
                  </div>
                } @else {
                  <footer class="account-actions">
                    @if (!account.isDefault) {
                      <button type="button" class="quiet-button" (click)="makeDefault(account)" [disabled]="saving()">
                        <app-icon name="star" [size]="13" /> Hacer principal
                      </button>
                    }
                    <button type="button" class="quiet-button" (click)="startEdit(account)">
                      <app-icon name="edit" [size]="13" /> Editar
                    </button>
                    <button type="button" class="remove-account-button" (click)="confirmDeleteId.set(account.id)">
                      <app-icon name="trash" [size]="13" /> Quitar
                    </button>
                  </footer>
                }
              </article>
            }
          </div>
        }
      </section>

      <p class="settings-footnote">
        <app-icon name="shield-check" [size]="14" />
        <span>Tus datos bancarios se guardan cifrados. Solo los enlaces individuales de pedidos y tandas muestran las cuentas activas de esta tienda.</span>
      </p>
    </main>
  `,
  styleUrl: './settings.component.css',
})
export class SettingsComponent implements OnInit {
  private readonly payoutAccountsService = inject(PayoutAccountsService);

  readonly accountKinds: PayoutAccountKindOption[] = [
    { value: 'clabe', label: 'CLABE interbancaria', hint: '18 dígitos; sirve para transferencias desde cualquier banco.' },
    { value: 'debitCard', label: 'Tarjeta de débito', hint: '16 dígitos; compártela solo si acepta transferencias o depósitos.' },
    { value: 'bankAccount', label: 'Cuenta bancaria', hint: 'Número de cuenta de 6 a 20 dígitos.' },
    { value: 'phone', label: 'Celular SPEI', hint: '10 dígitos vinculados a una cuenta para recibir SPEI.' },
  ];

  readonly accounts = signal<PayoutAccountDto[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly showForm = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly confirmDeleteId = signal<number | null>(null);
  readonly error = signal('');
  readonly notice = signal('');
  form = this.emptyForm();

  ngOnInit(): void {
    this.loadAccounts();
  }

  selectedKindHint(): string {
    return this.accountKinds.find(option => option.value === this.form.kind)?.hint ?? '';
  }

  numberLabel(): string {
    return this.numberLabelFor(this.form.kind);
  }

  numberLabelFor(kind: PayoutAccountKind): string {
    switch (kind) {
      case 'clabe': return 'CLABE interbancaria';
      case 'debitCard': return 'Número de tarjeta';
      case 'phone': return 'Celular SPEI';
      default: return 'Número de cuenta';
    }
  }

  numberPlaceholder(): string {
    switch (this.form.kind) {
      case 'clabe': return '18 dígitos';
      case 'debitCard': return '16 dígitos';
      case 'phone': return '10 dígitos';
      default: return 'Entre 6 y 20 dígitos';
    }
  }

  kindIcon(kind: PayoutAccountKind): AppIconName {
    switch (kind) {
      case 'clabe': return 'arrow-left-right';
      case 'debitCard': return 'credit-card';
      case 'phone': return 'smartphone';
      default: return 'landmark';
    }
  }

  startCreate(): void {
    this.editingId.set(null);
    this.form = this.emptyForm();
    this.error.set('');
    this.notice.set('');
    this.showForm.set(true);
  }

  startEdit(account: PayoutAccountDto): void {
    this.editingId.set(account.id);
    this.form = {
      kind: account.kind,
      holderName: account.holderName,
      bankName: account.bankName ?? '',
      alias: account.alias ?? '',
      accountNumber: '',
      notes: account.notes ?? '',
      isDefault: account.isDefault,
    };
    this.error.set('');
    this.notice.set('');
    this.showForm.set(true);
    this.confirmDeleteId.set(null);
  }

  cancelForm(): void {
    this.showForm.set(false);
    this.editingId.set(null);
    this.error.set('');
  }

  saveAccount(): void {
    this.error.set('');
    this.notice.set('');

    const holderName = this.form.holderName.trim();
    const accountNumber = this.form.accountNumber.replace(/[\s-]/g, '');
    if (!holderName) {
      this.error.set('Escribe el nombre del titular de la cuenta.');
      return;
    }

    const editingId = this.editingId();
    if (editingId === null && !accountNumber) {
      this.error.set('Escribe el número de cuenta.');
      return;
    }

    this.saving.set(true);
    if (editingId === null) {
      const request: CreatePayoutAccountRequest = {
        kind: this.form.kind,
        holderName,
        accountNumber,
        bankName: this.form.bankName.trim(),
        alias: this.form.alias.trim(),
        notes: this.form.notes.trim(),
        isDefault: this.form.isDefault,
      };
      this.payoutAccountsService.createAccount(request).subscribe({
        next: () => this.finishSave('La cuenta ya aparece en tus enlaces de pago.'),
        error: error => this.failSave(error),
      });
      return;
    }

    const request: UpdatePayoutAccountRequest = {
      kind: this.form.kind,
      holderName,
      bankName: this.form.bankName.trim(),
      alias: this.form.alias.trim(),
      notes: this.form.notes.trim(),
      isDefault: this.form.isDefault,
      ...(accountNumber ? { accountNumber } : {}),
    };
    this.payoutAccountsService.updateAccount(editingId, request).subscribe({
      next: () => this.finishSave('Se actualizaron los datos de pago de tu tienda.'),
      error: error => this.failSave(error),
    });
  }

  makeDefault(account: PayoutAccountDto): void {
    this.error.set('');
    this.notice.set('');
    this.saving.set(true);
    this.payoutAccountsService.updateAccount(account.id, { isDefault: true }).subscribe({
      next: () => this.finishSave('Esta cuenta será la primera que verán tus clientas.'),
      error: error => this.failSave(error),
    });
  }

  deleteAccount(account: PayoutAccountDto): void {
    this.error.set('');
    this.notice.set('');
    this.saving.set(true);
    this.payoutAccountsService.deleteAccount(account.id).subscribe({
      next: () => {
        this.confirmDeleteId.set(null);
        this.finishSave('La cuenta se quitó de los enlaces públicos.');
      },
      error: error => this.failSave(error),
    });
  }

  private loadAccounts(): void {
    this.loading.set(true);
    this.payoutAccountsService.getAccounts().subscribe({
      next: accounts => {
        this.accounts.set(accounts);
        this.loading.set(false);
      },
      error: error => {
        this.loading.set(false);
        this.error.set(this.errorMessage(error, 'No pudimos cargar las cuentas de pago. Intenta de nuevo.'));
      },
    });
  }

  private finishSave(message: string): void {
    this.saving.set(false);
    this.showForm.set(false);
    this.editingId.set(null);
    this.notice.set(message);
    this.loadAccounts();
  }

  private failSave(error: unknown): void {
    this.saving.set(false);
    this.error.set(this.errorMessage(error, 'No pudimos guardar los cambios. Intenta de nuevo.'));
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const response = error.error as { message?: unknown } | string | null;
      if (typeof response === 'string' && response.trim()) return response;
      if (response && typeof response === 'object' && typeof response.message === 'string') return response.message;
    }
    return fallback;
  }

  private emptyForm(): PayoutAccountForm {
    return {
      kind: 'clabe',
      holderName: '',
      bankName: '',
      alias: '',
      accountNumber: '',
      notes: '',
      isDefault: false,
    };
  }
}
