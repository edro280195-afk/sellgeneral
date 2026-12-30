import { Injectable, signal } from '@angular/core';
import { AppIconName } from '../../shared/components/app-icon/app-icon.registry';

export interface Toast {
    id: number;
    message: string;
    type: 'success' | 'error' | 'info' | 'warning';
    icon: AppIconName;
}

const TOAST_ICONS: Record<Toast['type'], AppIconName> = {
    success: 'check-circle',
    error: 'alert-circle',
    info: 'info',
    warning: 'alert-triangle'
};

@Injectable({ providedIn: 'root' })
export class ToastService {
    private nextId = 0;
    readonly toasts = signal<Toast[]>([]);

    show(message: string, type: Toast['type'] = 'info'): void {
        const cleanMessage = message
            .replace(/\p{Extended_Pictographic}/gu, '')
            .replace(/\uFE0F/g, '')
            .replace(/\s{2,}/g, ' ')
            .trim();
        const toast: Toast = {
            id: this.nextId++,
            message: cleanMessage || message,
            type,
            icon: TOAST_ICONS[type]
        };
        this.toasts.update(t => [...t, toast]);
        setTimeout(() => this.dismiss(toast.id), 4000);
    }

    success(message: string): void { this.show(message, 'success'); }
    error(message: string): void { this.show(message, 'error'); }
    info(message: string): void { this.show(message, 'info'); }
    warning(message: string): void { this.show(message, 'warning'); }

    dismiss(id: number): void {
        this.toasts.update(t => t.filter(x => x.id !== id));
    }
}
