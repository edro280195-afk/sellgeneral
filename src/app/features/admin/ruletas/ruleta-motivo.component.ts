import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RuletaTema } from './ruletas.util';

/**
 * Motivos SVG 100% inline (sin <use href="#...">) para garantizar renderizado
 * perfecto en iOS Safari / WebKit PWA con <base href="/">.
 */
@Component({
  selector: 'app-ruleta-motivo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 120 100" aria-hidden="true">
      @switch (tema()) {
        @case ('corona') {
          <path d="M14 34 36 58 60 18 84 58 106 34 97 84H23Z" fill="#f3c461" stroke="#a86f16" stroke-width="3" stroke-linejoin="round" />
          <path d="M60 18 84 58 97 84H60Z" fill="#a86f16" opacity=".2" />
          <path d="M23 74h74l-2 13H25Z" fill="#e63984" stroke="#a86f16" stroke-width="2.5" stroke-linejoin="round" />
          <g fill="#fff7fb" stroke="#d99a34" stroke-width="2.5">
            <circle cx="14" cy="30" r="8" />
            <circle cx="60" cy="14" r="10" />
            <circle cx="106" cy="30" r="8" />
            <circle cx="42" cy="80.5" r="3.6" />
            <circle cx="78" cy="80.5" r="3.6" />
          </g>
          <path d="M60 66c-9-6-13-10-13-15a6.5 6.5 0 0 1 13-2 6.5 6.5 0 0 1 13 2c0 5-4 9-13 15Z" fill="#e02b7b" />
        }
        @case ('mono') {
          <path d="M52 46C44 62 34 78 18 90l17-1 7 9C54 82 60 64 60 48ZM68 46c8 16 18 32 34 44l-17-1-7 9C66 82 60 64 60 48Z" fill="#c21c68" stroke="#8f0d4a" stroke-width="2.5" stroke-linejoin="round" />
          <path d="M58 38C44 14 16 2 8 12c-6 9-5 40 3 50 9 8 34-4 47-18ZM62 38C76 14 104 2 112 12c6 9 5 40-3 50-9 8-34-4-47-18Z" fill="#f45c9b" stroke="#8f0d4a" stroke-width="2.5" stroke-linejoin="round" />
          <path d="M15 17c8-4 20 1 30 11M105 17c-8-4-20 1-30 11" stroke="#fff" stroke-opacity=".75" stroke-width="3" fill="none" stroke-linecap="round" />
          <rect x="48" y="28" width="24" height="25" rx="10" fill="#ff7eb6" stroke="#8f0d4a" stroke-width="2.5" />
          <path d="M54 34q6-3 12 0" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" />
        }
        @case ('corazon') {
          <path d="M60 92C26 70 10 52 10 33A24 24 0 0 1 60 25a24 24 0 0 1 50 8c0 19-16 37-50 59Z" fill="#c48bec" stroke="#5f2288" stroke-width="3" />
          <path d="M60 92c34-22 50-40 50-59a24 24 0 0 0-14-21c6 26-8 52-36 80Z" fill="#5f2288" opacity=".22" />
          <path d="M22 34a14 14 0 0 1 14-14" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" />
          <path d="M60 40l4.5 11.5L76 56l-11.5 4.5L60 72l-4.5-11.5L44 56l11.5-4.5Z" fill="#fff3cf" stroke="#d99a34" stroke-width="1.5" />
        }
        @case ('estrella') {
          <path d="M60 8 74 36 105 40 82 62 88 93 60 78 32 93 38 62 15 40 46 36Z" fill="#f7c85c" stroke="#a6690f" stroke-width="3" stroke-linejoin="round" />
          <path d="M60 8 74 36 105 40 82 62 88 93 60 78Z" fill="#a6690f" opacity=".16" />
          <circle cx="60" cy="54" r="10" fill="#fff7dc" stroke="#d48a18" stroke-width="2" />
        }
        @case ('diamante') {
          <path d="M30 16h60l20 26-50 48L10 42Z" fill="#6ad5cc" stroke="#14635d" stroke-width="3" stroke-linejoin="round" />
          <path d="M10 42h100M30 16l14 26 16 48 16-48 14-26" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.5" stroke-linejoin="round" />
          <path d="M60 90 110 42 90 16H60Z" fill="#14635d" opacity=".16" />
        }
      }
    </svg>
  `,
  styles: [':host{display:inline-flex;align-items:center;justify-content:center} svg{width:100%;height:100%;display:block}'],
})
export class RuletaMotivoComponent {
  readonly tema = input<RuletaTema>('corona');
}
