import { Component, computed, input, linkedSignal } from '@angular/core';
import { ImageWidth, MediaUrlPipe } from './media-url';

/** Une image de la médiathèque : essaie chaque adresse dans l'ordre, puis montre l'initiale du titre. */
@Component({
  selector: 'app-cover',
  imports: [MediaUrlPipe],
  styleUrl: './cover.css',
  template: `
    @if (current(); as path) {
      <img [src]="path | mediaUrl: width()" alt="" loading="lazy" decoding="async" (error)="next()" />
    } @else {
      <span aria-hidden="true">{{ initial() }}</span>
    }
  `,
})
export class Cover {
  /** Les adresses possibles, la meilleure d'abord ; les vides sont ignorées. */
  readonly sources = input.required<readonly (string | undefined)[]>();
  readonly title = input.required<string>();
  readonly width = input<ImageWidth>(320);

  private readonly paths = computed(() => this.sources().filter((x): x is string => !!x), { equal: (a, b) => a.join() === b.join() });
  private readonly attempt = linkedSignal({ source: this.paths, computation: () => 0 });

  protected readonly current = computed(() => this.paths()[this.attempt()]);
  protected readonly initial = computed(() => [...this.title().trim()][0]?.toLocaleUpperCase('fr') ?? '');

  protected next(): void {
    this.attempt.update((x) => x + 1);
  }
}
