import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, timeout } from 'rxjs';
import { errorMessage } from '../api/api-error';
import type { BookView, ProgressReport } from '../api/types';
import { Comic } from './comic';
import { Novel, THEMES, type Theme } from './novel';
import { type Reading, lengthOf, sectionOf } from './reader';

const STORAGE_KEY = 'media-hub.reader';
const REPORT_AFTER = 1500;
/** La part de l'écran, de chaque côté, où un appui tourne la page. */
const SIDE = 0.3;

const DEFAULTS = {
  double: false,
  fitWidth: false,
  size: 100,
  theme: 'night' as Theme,
  /** Le sens de lecture corrigé à la main, par série. */
  rtl: {} as Record<string, boolean>,
};

/** La liseuse : une BD ou un manga (cbz), un roman (epub). */
@Component({
  selector: 'app-reader-page',
  imports: [Comic, Novel],
  styleUrl: './reader-page.css',
  host: {
    'data-kind': 'books',
    '(window:keydown)': 'onKey($event)',
    '(document:visibilitychange)': 'onHidden()',
  },
  template: `
    <main>
      @if (failure(); as failure) {
        <div class="failure" role="alert">
          <h1>Lecture impossible</h1>
          <p>{{ failure }}</p>
          <div class="row">
            <button type="button" (click)="start()">Réessayer</button>
            <button type="button" (click)="exit()">Retour</button>
          </div>
        </div>
      } @else {
        @if (book(); as book) {
          <div class="stage" (click)="onTap($event)" (touchstart)="onTouch($event)" (touchend)="onRelease($event)">
            @if (book.pages) {
              <app-comic #reading [book]="book" [double]="prefs().double" [fitWidth]="prefs().fitWidth" [rtl]="rtl()" />
            } @else {
              <app-novel #reading [book]="book" [size]="prefs().size" [theme]="prefs().theme" />
            }
          </div>
        }

        <p class="notice" role="status">{{ notice() || (book() ? '' : 'Chargement…') }}</p>

        <div class="bars" [class.hidden]="!bars()">
          <div class="row">
            <button type="button" (click)="exit()">Retour</button>
            <div class="heading">
              <h1>{{ book()?.title }}</h1>
              <p>{{ detail() }}</p>
            </div>
          </div>

          @if (book(); as book) {
            <div class="bottom">
              <input
                type="range"
                min="1"
                [attr.aria-label]="book.pages ? 'Page' : 'Chapitre'"
                [attr.dir]="rtl() ? 'rtl' : null"
                [max]="book.pages ?? book.chapters!.length"
                [value]="place()?.step ?? 1"
                [attr.aria-valuetext]="place()?.label"
                (change)="reading()?.jump($any($event.target).valueAsNumber)"
              />
              <div class="row">
                <button type="button" (click)="turn(-1)">Page précédente</button>
                <button type="button" (click)="turn(1)">Page suivante</button>
                <span class="space"></span>
                @if (book.pages) {
                  <button type="button" [attr.aria-pressed]="prefs().double" (click)="change({ double: !prefs().double })">
                    Double page
                  </button>
                  <button type="button" [attr.aria-pressed]="prefs().fitWidth" (click)="change({ fitWidth: !prefs().fitWidth })">
                    Pleine largeur
                  </button>
                  <button type="button" [attr.aria-pressed]="rtl()" (click)="flip()">De droite à gauche</button>
                } @else {
                  @if (book.toc?.length) {
                    <!-- Un menu, pas un choix gardé : on peut revenir deux fois au même endroit. -->
                    <select #toc aria-label="Sommaire" (change)="openSection(+toc.value); toc.value = ''">
                      <option value="">Sommaire</option>
                      @for (entry of book.toc; track $index) {
                        <option [value]="$index">{{ '  '.repeat(entry.level) + entry.title }}</option>
                      }
                    </select>
                  }
                  <button
                    type="button"
                    aria-label="Texte plus petit"
                    [disabled]="prefs().size <= 70"
                    (click)="change({ size: prefs().size - 10 })"
                  >
                    A−
                  </button>
                  <button
                    type="button"
                    aria-label="Texte plus grand"
                    [disabled]="prefs().size >= 220"
                    (click)="change({ size: prefs().size + 10 })"
                  >
                    A+
                  </button>
                  <select aria-label="Couleurs de la page" (change)="change({ theme: $any($event.target).value })">
                    @for (theme of themes; track theme.id) {
                      <option [value]="theme.id" [selected]="theme.id === prefs().theme">{{ theme.label }}</option>
                    }
                  </select>
                }
                @if (book.next) {
                  <button type="button" (click)="goNext()">Volume suivant</button>
                }
                <button type="button" (click)="toggleFullscreen()">Plein écran</button>
              </div>
            </div>
          }
        </div>
      }
    </main>
  `,
})
export class ReaderPage {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  protected readonly reading = viewChild<Reading>('reading');
  private readonly novel = viewChild(Novel);

  /** Le livre à lire, donné par l'adresse de la page. */
  readonly id = input.required<string>();

  protected readonly book = signal<BookView | null>(null);
  protected readonly failure = signal('');
  protected readonly notice = signal('');
  protected readonly bars = signal(true);
  protected readonly prefs = signal(restore());
  protected readonly themes = Object.entries(THEMES).map(([id, { label }]) => ({ id, label }));

  protected readonly place = computed(() => this.reading()?.place());
  protected readonly rtl = computed(() => {
    const book = this.book();

    return !!book && (this.prefs().rtl[book.item] ?? !!book.rtl);
  });
  protected readonly detail = computed(() =>
    [sectionOf(this.book()?.toc, (this.place()?.step ?? 1) - 1), this.place()?.label].filter(Boolean).join(' · '),
  );

  /** La dernière position que l'API connaît : ouvrir un livre déjà lu ne le remet pas « en cours ». */
  private saved = 0;
  /** Au bout du volume, il faut demander deux fois la suite. */
  private atEnd = false;
  private touch: { x: number; y: number } | null = null;
  private request = 0;
  private reportTimer = 0;
  private noticeTimer = 0;

  constructor() {
    const title = inject(Title);

    effect(() => {
      this.id();
      untracked(() => this.start());
    });
    effect(() => {
      const book = this.book();
      if (book) title.setTitle(`${book.title} · Médiathèque`);
    });
    effect(() => {
      this.place();
      this.atEnd = false;
      this.notice.set('');
      clearTimeout(this.reportTimer);
      this.reportTimer = window.setTimeout(() => this.report()?.subscribe(), REPORT_AFTER);
    });

    inject(DestroyRef).onDestroy(() => {
      this.request++;
      clearTimeout(this.reportTimer);
      clearTimeout(this.noticeTimer);
      if (document.fullscreenElement) void document.exitFullscreen();
    });
  }

  /** Avant de quitter la page : la fiche relit la progression aussitôt, elle doit déjà être enregistrée. */
  leave(): Observable<boolean> {
    return (
      this.report()?.pipe(
        timeout(2000),
        map(() => true),
        catchError(() => of(true)),
      ) ?? of(true)
    );
  }

  protected start(): void {
    const request = ++this.request;

    this.book.set(null);
    this.failure.set('');
    this.notice.set('');
    this.bars.set(true);
    this.http.get<BookView>(`/api/book/${encodeURIComponent(this.id())}`).subscribe({
      next: (book) => {
        if (request !== this.request) return;
        if (!book.pages && !book.chapters?.length) {
          const empty =
            book.readable === false ? `Le format ${book.format} ne se lit pas dans le navigateur.` : 'Ce livre n’a aucune page.';
          this.failure.set(empty);

          return;
        }

        this.saved = book.position;
        this.book.set(book);
      },
      error: (error: unknown) => {
        if (request === this.request) this.failure.set(errorMessage(error));
      },
    });
  }

  protected turn(direction: 1 | -1, advance = false): void {
    const reading = this.reading();

    if (!reading || (advance ? reading.advance(direction) : reading.turn(direction)) || direction < 0) return;

    const next = this.book()?.next;

    if (next && this.atEnd) this.goNext();
    else this.notify(next ? 'Fin du volume. Encore une fois pour ouvrir le suivant.' : 'C’est la fin.');
    this.atEnd = true;
  }

  protected goNext(): void {
    const next = this.book()?.next;

    if (!next) return;
    this.report()?.subscribe();
    void this.router.navigate(['/livre', next.id], { replaceUrl: true, state: { fromItem: this.cameFromItem() } });
  }

  protected exit(): void {
    const item = this.book()?.item;

    if (this.cameFromItem()) this.location.back();
    else void this.router.navigate(item ? ['/titre', item] : ['/'], { replaceUrl: true });
  }

  private cameFromItem(): boolean {
    return !!(this.location.getState() as { fromItem?: boolean } | null)?.fromItem;
  }

  protected change(prefs: Partial<typeof DEFAULTS>): void {
    this.prefs.update((x) => ({ ...x, ...prefs }));

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs()));
    } catch {
      // Stockage refusé par le navigateur : le choix dure jusqu'à la fermeture du livre.
    }
  }

  protected flip(): void {
    this.change({ rtl: { ...this.prefs().rtl, [this.book()!.item]: !this.rtl() } });
  }

  protected openSection(index: number): void {
    const entry = this.book()?.toc?.[index];

    if (entry) this.novel()?.go(entry.chapter, entry.anchor);
  }

  protected toggleFullscreen(): void {
    void (document.fullscreenElement ? document.exitFullscreen() : this.host.requestFullscreen()).catch(() => undefined);
  }

  /** Un appui sur un côté tourne la page, au milieu il montre ou cache les commandes. */
  protected onTap(event: MouseEvent): void {
    if ((event.target as Element).closest('button') || zoomed()) return;

    const link = this.novel()?.follow(event.clientX, event.clientY) ?? 'none';

    if (link === 'outside') this.notify('Ce lien mène hors du livre.');
    if (link !== 'none') return;

    const x = event.clientX / innerWidth;

    if (x < SIDE) this.turnToward(-1);
    else if (x > 1 - SIDE) this.turnToward(1);
    else this.bars.update((shown) => !shown);
  }

  protected onTouch(event: TouchEvent): void {
    const [finger] = event.touches;

    this.touch = event.touches.length === 1 && !zoomed() ? { x: finger.clientX, y: finger.clientY } : null;
  }

  /** Le doigt vers la gauche montre ce qui est à droite. */
  protected onRelease(event: TouchEvent): void {
    if (!this.touch) return;

    const x = event.changedTouches[0].clientX - this.touch.x;
    const y = event.changedTouches[0].clientY - this.touch.y;

    this.touch = null;
    if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) this.turnToward(x < 0 ? 1 : -1);
  }

  private turnToward(side: 1 | -1): void {
    this.bars.set(false);
    this.turn(this.rtl() ? (-side as 1 | -1) : side);
  }

  protected onKey(event: KeyboardEvent): void {
    const target = event.target;

    if (event.ctrlKey || event.metaKey || event.altKey || !this.book()) return;
    // Cachées, les commandes ne prennent pas le focus : Tab les ramène d'abord.
    if (event.key === 'Tab' || event.key === 'Escape') this.bars.set(true);
    if (target instanceof HTMLSelectElement || target instanceof HTMLInputElement) return;

    const onButton = target instanceof HTMLButtonElement;
    const action = {
      ArrowLeft: () => this.turnToward(-1),
      ArrowRight: () => this.turnToward(1),
      ArrowUp: () => this.turn(-1, true),
      ArrowDown: () => this.turn(1, true),
      PageUp: () => this.turn(-1, true),
      PageDown: () => this.turn(1, true),
      ' ': onButton ? undefined : () => this.turn(1, true),
      Enter: onButton ? undefined : () => this.bars.update((x) => !x),
      f: () => this.toggleFullscreen(),
    }[event.key];

    if (!action) return;
    event.preventDefault();
    action();
  }

  protected onHidden(): void {
    if (document.hidden) this.report()?.subscribe();
  }

  private report(): Observable<unknown> | undefined {
    const book = this.book();
    const at = this.place()?.at;

    if (!book || at === undefined) return undefined;

    const duration = lengthOf(book);

    // Un livre d'une seule page est fini dès l'ouverture, sans que la position ait changé.
    if (at === this.saved && at < duration - 1) return undefined;
    this.saved = at;

    const body: ProgressReport = { entry: book.id, position: at, duration };

    // `keepalive` : la requête part même si l'onglet se ferme. Un échec n'interrompt pas la lecture, la page suivante le rattrape.
    return this.http.post('/api/progress', body, { keepalive: true }).pipe(catchError(() => of(null)));
  }

  private notify(text: string): void {
    this.notice.set(text);
    clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => this.notice.set(''), 5000);
  }
}

/** Agrandie avec deux doigts, la page se déplace au doigt : ces gestes ne tournent plus les pages. */
function zoomed(): boolean {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

function restore(): typeof DEFAULTS {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<typeof DEFAULTS>) };
  } catch {
    return DEFAULTS;
  }
}
