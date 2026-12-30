import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Toast, ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../app-icon/app-icon.component';

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fixed top-4 right-4 left-4 sm:left-auto z-[120] flex flex-col items-end gap-2.5 pointer-events-none">
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="pointer-events-auto max-w-sm w-full rounded-2xl px-4 py-3.5 shadow-xl border backdrop-blur-md flex items-center gap-3 cursor-pointer"
          [class]="getToastClass(toast.type)"
          style="animation: toastSlideIn 0.32s cubic-bezier(0.34, 1.56, 0.64, 1) forwards"
          (click)="toastService.dismiss(toast.id)">
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                [class]="getIconWrapClass(toast.type)">
            <app-icon [name]="toast.icon" [size]="18" />
          </span>
          <p class="text-sm font-bold flex-1 leading-snug"
             (click)="toast.message.includes('actualizar') ? reload() : null">
            {{ toast.message }}
          </p>
          <button type="button"
                  aria-label="Cerrar aviso"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-current opacity-60 hover:opacity-100 transition-opacity"
                  (click)="toastService.dismiss(toast.id); $event.stopPropagation()">
            <app-icon name="x" [size]="15" />
          </button>
        </div>
      }
    </div>
  `
})
export class ToastComponent {
  readonly toastService = inject(ToastService);

  getToastClass(type: Toast['type']): string {
    const classes: Record<Toast['type'], string> = {
      success: 'bg-white/95 border-emerald-200 text-emerald-950',
      error: 'bg-white/95 border-rose-200 text-rose-950',
      info: 'bg-white/95 border-pink-200 text-pink-950',
      warning: 'bg-white/95 border-amber-200 text-amber-950'
    };
    return classes[type] || classes.info;
  }

  getIconWrapClass(type: Toast['type']): string {
    const classes: Record<Toast['type'], string> = {
      success: 'bg-emerald-100 text-emerald-700',
      error: 'bg-rose-100 text-rose-700',
      info: 'bg-pink-100 text-pink-700',
      warning: 'bg-amber-100 text-amber-700'
    };
    return classes[type] || classes.info;
  }

  reload(): void {
    window.location.reload();
  }
}
