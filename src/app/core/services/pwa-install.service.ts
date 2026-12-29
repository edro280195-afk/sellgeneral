import { Injectable, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID } from '@angular/core';

interface InstallPromptEvent extends Event {
    prompt(): Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

@Injectable({ providedIn: 'root' })
export class PwaInstallService {
    private readonly platformId = inject(PLATFORM_ID);
    private readonly deferredPrompt = signal<InstallPromptEvent | null>(null);
    private readonly installed = signal(false);
    private readonly ios = signal(false);
    private readonly inAppBrowser = signal(false);
    private readonly mobile = signal(false);

    readonly isInstalled = this.installed.asReadonly();
    readonly isIos = this.ios.asReadonly();
    readonly isInAppBrowser = this.inAppBrowser.asReadonly();
    readonly isMobile = this.mobile.asReadonly();
    readonly canInstall = computed(() => !!this.deferredPrompt() && !this.installed());

    constructor() {
        if (!isPlatformBrowser(this.platformId)) return;

        const ua = window.navigator.userAgent || '';
        const standalone = window.matchMedia('(display-mode: standalone)').matches ||
            (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
        this.installed.set(standalone);

        const isIosDevice = /iPad|iPhone|iPod/i.test(ua) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        this.ios.set(isIosDevice);
        this.mobile.set(isIosDevice || /Android|Mobi/i.test(ua));
        this.inAppBrowser.set(/FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|TikTok|Snapchat|MicroMessenger/i.test(ua));

        window.addEventListener('beforeinstallprompt', (event) => {
            event.preventDefault();
            this.deferredPrompt.set(event as InstallPromptEvent);
        });

        window.addEventListener('appinstalled', () => {
            this.deferredPrompt.set(null);
            this.installed.set(true);
        });
    }

    async install(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
        const prompt = this.deferredPrompt();
        if (!prompt) return 'unavailable';

        this.deferredPrompt.set(null);
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice.outcome === 'accepted') {
            this.installed.set(true);
        }
        return choice.outcome;
    }
}
