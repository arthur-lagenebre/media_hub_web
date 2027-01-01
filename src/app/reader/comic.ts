import { Component, ElementRef, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import type { BookView } from '../api/types';
import { MediaUrls } from '../media/media-url';
import { type Place, type Reading, viewsOf } from './reader';

const KEPT_BEFORE = 3;
const KEPT_AFTER = 4;

/** Les pages d'une BD ou d'un manga, une par une ou deux par deux. */
@Component({
  selector: 'app-comic',
  styleUrl: './comic.css',
  host: {
    '[class.fit-width]': 'fitWidth()',
    '[class.rtl]': 'rtl()',
    '(window:resize)': 'landscape.set(isLandscape())',
  },
  template: `
    <div class="view" [class.two]="view().length > 1">
      @for (page of view(); track $index) {
        @if (broken().has(page)) {
          <div class="broken" role="alert">
            <p>La page {{ page + 1 }} n’est pas venue.</p>
            <button type="button" (click)="retry(page)">Réessayer</button>
          </div>
        } @else {
          <img [src]="urlOf(page)" [alt]="'Page ' + (page + 1)" (error)="markBroken(page)" />
        }
      }
    </div>
  `,
})
export class Comic implements Reading {
  private readonly urls = inject(MediaUrls);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  readonly book = input.required<BookView>();
  readonly double = input(false);
  readonly fitWidth = input(false);
  readonly rtl = input(false);

  private readonly pages = computed(() => this.book().pages ?? 0);
  private readonly page = linkedSignal(() => this.within(this.book().position));
  private readonly wide = signal<ReadonlySet<number>>(new Set());
  protected readonly broken = signal<ReadonlySet<number>>(new Set());
  protected readonly landscape = signal(this.isLandscape());

  private readonly views = computed(() => viewsOf(this.pages(), this.double() && this.landscape(), this.wide()));
  private readonly index = computed(() => this.views().findIndex((x) => x.includes(this.page())));
  protected readonly view = computed(() => this.views()[this.index()] ?? [], { equal: (a, b) => a.join() === b.join() });

  readonly place = computed<Place>(() => {
    const view = this.view();
    const first = view[0] ?? 0;
    const last = view.at(-1) ?? 0;
    const total = this.pages();

    return {
      // Deux pages dont la dernière du tome : il est lu.
      at: last === total - 1 ? last : first,
      step: first + 1,
      label: last > first ? `Pages ${first + 1} et ${last + 1} sur ${total}` : `Page ${first + 1} sur ${total}`,
    };
  });

  /** Les pages voisines, demandées d'avance : elles s'affichent aussitôt, et on sait lesquelles sont en largeur. */
  private readonly kept = new Map<number, HTMLImageElement>();

  constructor() {
    effect(() => {
      const view = this.view();
      const from = (view[0] ?? 0) - KEPT_BEFORE;
      const to = Math.min((view.at(-1) ?? 0) + KEPT_AFTER, this.pages() - 1);

      this.host.scrollTo?.(0, 0);
      for (const page of this.kept.keys()) if (page < from || page > to) this.kept.delete(page);
      for (let page = Math.max(0, from); page <= to; page++) if (!this.kept.has(page)) this.fetch(page);
    });
  }

  turn(direction: 1 | -1): boolean {
    const next = this.views()[this.index() + direction];

    if (next) this.page.set(next[0]);

    return !!next;
  }

  advance(direction: 1 | -1): boolean {
    const { scrollTop, scrollHeight, clientHeight } = this.host;
    const room = direction > 0 ? scrollHeight - clientHeight - scrollTop : scrollTop;

    if (room < 4) return this.turn(direction);
    this.host.scrollBy(0, direction * clientHeight * 0.85);

    return true;
  }

  jump(step: number): void {
    this.page.set(this.within(step - 1));
  }

  protected urlOf(page: number): string {
    return this.urls.of(this.book().page_url!.replace('{n}', String(page)));
  }

  protected markBroken(page: number): void {
    this.kept.delete(page);
    this.broken.update((x) => new Set(x).add(page));
  }

  protected retry(page: number): void {
    this.broken.update((x) => new Set([...x].filter((y) => y !== page)));
  }

  protected isLandscape(): boolean {
    return innerWidth > innerHeight;
  }

  private within(page: number): number {
    return Math.max(0, Math.min(Math.floor(page), this.pages() - 1));
  }

  private fetch(page: number): void {
    const image = new Image();

    image.onload = () => {
      if (image.naturalWidth > image.naturalHeight) this.wide.update((x) => new Set(x).add(page));
    };
    image.src = this.urlOf(page);
    this.kept.set(page, image);
  }
}
