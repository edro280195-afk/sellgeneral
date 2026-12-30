import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RuletasPrepararComponent } from './ruletas-preparar.component';
import { RuletasShowComponent } from './ruletas-show.component';

/** Gala de Ruletas personalizables. Entra siempre por la preparación privada, nunca directo al show. */
@Component({
  selector: 'app-ruletas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RuletasPrepararComponent, RuletasShowComponent],
  template: `
    @if (enShow()) {
      <app-ruletas-show (salir)="enShow.set(false)" />
    } @else {
      <app-ruletas-preparar (iniciar)="enShow.set(true)" />
    }
  `,
})
export class RuletasComponent {
  readonly enShow = signal(false);
}
