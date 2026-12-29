import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { firstValueFrom } from 'rxjs';

@Injectable({
    providedIn: 'root'
})
export class PushNotificationService {
    private http = inject(HttpClient);
    private readonly VAPID_PUBLIC_KEY = environment.vapidPublicKey;

    async requestPermission(): Promise<boolean> {
        if (!('Notification' in window)) return false;
        const permission = await Notification.requestPermission();
        return permission === 'granted';
    }

    /**
     * Suscribe este navegador a Web Push. El backend NO confía en el rol que se declara:
     *  - 'admin'  → exige la sesión (JWT) de dueña/administradora; el interceptor la adjunta.
     *  - 'client' → exige el token del pedido (`orderToken`); la clienta y el negocio salen de ese pedido.
     *  - 'driver' → exige el token de una ruta existente (`routeToken`).
     */
    async subscribeToNotifications(role: 'admin' | 'driver' | 'client' | 'buyer', identifiers: { orderToken?: string, routeToken?: string } = {}): Promise<void> {
        if (!('serviceWorker' in navigator)) return;

        const registration = await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();

        if (!subscription) {
            subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: this.urlBase64ToUint8Array(this.VAPID_PUBLIC_KEY)
            });
        }

        const subData = subscription.toJSON();
        await firstValueFrom(this.http.post(`${environment.apiUrl}/push/subscribe`, {
            endpoint: subData.endpoint,
            keys: {
                p256dh: subData.keys?.['p256dh'],
                auth: subData.keys?.['auth']
            },
            role: role,
            orderToken: identifiers.orderToken,
            driverRouteToken: identifiers.routeToken
        }));

        console.log('Push Subscription synced with backend ✨');
    }

    getPermissionState(): NotificationPermission | 'unsupported' {
        if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
        return Notification.permission;
    }

    async isSubscribed(): Promise<boolean> {
        if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
            return false;
        }
        try {
            const registration = await navigator.serviceWorker.ready;
            const sub = await registration.pushManager.getSubscription();
            return !!sub;
        } catch {
            return false;
        }
    }

    private urlBase64ToUint8Array(base64String: string) {
        const padding = '='.repeat((4 - base64String.length % 4) % 4);
        const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; ++i) {
            outputArray[i] = rawData.charCodeAt(i);
        }
        return outputArray;
    }
}
