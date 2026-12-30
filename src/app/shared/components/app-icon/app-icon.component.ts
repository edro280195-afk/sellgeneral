import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AppIconName, getAppIconPaths } from './app-icon.registry';

@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex shrink-0 items-center justify-center align-middle leading-none',
    '[attr.aria-hidden]': 'label() ? null : "true"',
    '[attr.aria-label]': 'label() || null',
    '[attr.role]': 'label() ? "img" : null'
  },
  template: `
    <svg [attr.width]="size()"
         [attr.height]="size()"
         viewBox="0 0 24 24"
         [attr.fill]="filled() ? 'currentColor' : 'none'"
         stroke="currentColor"
         [attr.stroke-width]="strokeWidth()"
         stroke-linecap="round"
         stroke-linejoin="round"
         class="block">
      @for (d of paths(); track d) {
        <path [attr.d]="d" />
      }
    </svg>
  `
})
export class AppIconComponent {
  readonly name = input.required<AppIconName | string>();
  readonly size = input<number>(18);
  readonly strokeWidth = input<number>(1.9);
  readonly filled = input<boolean>(false);
  readonly label = input<string>('');

  protected readonly paths = computed(() => getAppIconPaths(this.name()));
}
