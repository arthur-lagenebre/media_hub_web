import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../api/api-error';
import type { BookView } from '../api/types';
import { MediaUrls } from '../media/media-url';
import { type Place, type Reading, chapterPath, parseChapter, prepareChapter, targetOf, withTokens } from './reader';

const EMPTY = '<!doctype html>';
/** Assez pour dire « presque au bout » sans dire « chapitre suivant ». */
const ALMOST = 0.999;

export const THEMES = {
  night: { label: 'Nuit', paper: '#15181c', ink: '#d9d5cc' },
  sepia: { label: 'Sépia', paper: '#f1e6d0', ink: '#3b3226' },
  day: { label: 'Jour', paper: '#ffffff', ink: '#1b1b1b' },
};
export type Theme = keyof typeof THEMES;

/**
 * Un roman, chapitre par chapitre, coupé en pages de la taille de l'écran.
 * Le chapitre est posé dans un cadre sans script ; c'est la page qui reçoit les gestes, car Safari
 * peut ne pas lancer d'écouteur dans un tel cadre.
 */
@Component({
  selector: 'app-novel',
  styleUrl: './novel.css',
  host: { '(window:resize)': 'layout()', '[style.background]': 'paper()' },
  template: `
    <iframe #frame title="Texte du livre" sandbox="allow-same-origin" srcdoc="<!doctype html>" tabindex="-1" (load)="onFrame()"></iframe>
    @if (failure(); as failure) {
      <div class="broken" role="alert">
        <p>{{ failure }}</p>
        <button type="button" (click)="open(chapter(), fraction())">Réessayer</button>
      </div>
    }
  `,
})
export class Novel implements Reading {
  private readonly http = inject(HttpClient);
  private readonly urls = inject(MediaUrls);
  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');

  readonly book = input.required<BookView>();
  /** La taille du texte, en pour cent. */
  readonly size = input(100);
  readonly theme = input<Theme>('night');

  protected readonly failure = signal('');
  protected readonly paper = computed(() => THEMES[this.theme()].paper);
  readonly chapter = signal(0);
  private readonly page = signal(0);
  /** 0 tant que le chapitre n'est pas mis en page. */
  private readonly pages = signal(0);
  /** La part du chapitre déjà lue. Elle ne change que quand on tourne une page : une autre taille de texte la garde. */
  protected readonly fraction = signal(0);

  private readonly chapters = computed(() => this.book().chapters ?? []);

  readonly place = computed<Place>(() => {
    const chapter = this.chapter();
    const total = this.chapters().length;
    const pages = this.pages();
    const finished = chapter === total - 1 && pages > 0 && this.page() === pages - 1;

    return {
      at: finished ? total : chapter + Math.min(this.fraction(), ALMOST),
      step: chapter + 1,
      label: `Chapitre ${chapter + 1} sur ${total}` + (pages ? `, page ${this.page() + 1} sur ${pages}` : ''),
    };
  });

  private started = false;
  /** Change à chaque chapitre demandé : une réponse en retard ne remplace pas la dernière. */
  private request = 0;
  private sheet?: HTMLStyleElement;

  constructor() {
    effect(() => {
      this.size();
      this.theme();
      untracked(() => this.layout());
    });
    inject(DestroyRef).onDestroy(() => this.request++);
  }

  turn(direction: 1 | -1): boolean {
    const page = this.page() + direction;

    // Le chapitre arrive : ce geste n'a pas encore de page à tourner.
    if (!this.pages()) return true;
    if (page >= 0 && page < this.pages()) {
      this.show(page);

      return true;
    }

    const chapter = this.chapter() + direction;

    if (chapter < 0 || chapter >= this.chapters().length) return false;
    void this.open(chapter, direction < 0 ? ALMOST : 0);

    return true;
  }

  advance(direction: 1 | -1): boolean {
    return this.turn(direction);
  }

  jump(step: number): void {
    void this.open(step - 1);
  }

  /** Va à un endroit du livre ; le chapitre affiché n'est pas redemandé. */
  go(chapter: number, anchor: string): void {
    if (chapter !== this.chapter() || !this.pages()) void this.open(chapter, 0, anchor);
    else this.show(this.pageOf(anchor) ?? 0);
  }

  /** Suit le lien qui se trouve à ce point de l'écran, s'il y en a un. */
  follow(x: number, y: number): 'none' | 'followed' | 'outside' {
    return this.followLink(this.document()?.elementFromPoint(x, y));
  }

  protected onFrame(): void {
    const frame = this.frame().nativeElement;

    // Un lien suivi sans passer par nous (un lecteur d'écran) a vidé le cadre : on le remet.
    if (frame.contentDocument?.URL !== 'about:srcdoc') {
      frame.srcdoc = EMPTY;

      return;
    }

    const at = this.book().position;
    const chapter = Math.max(0, Math.min(Math.floor(at), this.chapters().length - 1));

    void (this.started ? this.open(this.chapter(), this.fraction()) : this.open(chapter, Math.max(0, at - chapter)));
    this.started = true;
  }

  protected async open(chapter: number, fraction = 0, anchor = ''): Promise<void> {
    const request = ++this.request;
    const path = chapterPath(this.chapters()[chapter] ?? '');

    this.failure.set('');
    this.chapter.set(chapter);
    this.fraction.set(fraction);
    this.page.set(0);
    this.pages.set(0);

    try {
      const content = parseChapter(await this.read(path));
      const sheets = prepareChapter(content, path, (x) => this.urls.of(x));

      // Un style qui manque ne retient pas le texte.
      await Promise.all(
        sheets.map(
          async (x) => (x.style.textContent = withTokens(await this.read(x.path).catch(() => ''), x.path, (y) => this.urls.of(y))),
        ),
      );
      if (request !== this.request) return;

      this.mount(content);
      this.layout();
      if (anchor) this.show(this.pageOf(anchor) ?? 0);

      const landed = this.page();

      // Les images et les polices arrivées changent la mise en page : la page lue, elle, reste.
      await Promise.all([this.document()!.fonts?.ready, ...this.images().map((x) => x.decode().catch(() => undefined))]);
      if (request !== this.request) return;

      const moved = this.page() !== landed;

      this.layout();
      if (anchor && !moved) this.show(this.pageOf(anchor) ?? 0);
    } catch (error) {
      if (request === this.request) this.failure.set(errorMessage(error));
    }
  }

  private read(path: string): Promise<string> {
    return firstValueFrom(this.http.get(this.urls.of(path), { responseType: 'text' }));
  }

  private document(): Document | null {
    return this.frame().nativeElement.contentDocument;
  }

  /** Les mêmes images, chargées par la page elle-même. */
  private images(): HTMLImageElement[] {
    return [...this.document()!.images].map((x) => Object.assign(new Image(), { src: x.src }));
  }

  private mount(content: Document): void {
    const target = this.document()!;
    let root = content.documentElement;

    if (root.localName !== 'html') {
      // Une illustration peut être un chapitre à elle seule, sans page autour.
      const image = root;
      root = new DOMParser().parseFromString(EMPTY, 'text/html').documentElement;
      root.querySelector('body')!.append(image);
    }

    target.documentElement.replaceWith(target.adoptNode(root));
    this.sheet = target.createElement('style');
    root.append(this.sheet);
    root.addEventListener('click', (event) => {
      event.preventDefault();
      this.followLink(event.target as Element);
    });
  }

  /** Coupe le chapitre en colonnes d'un écran, ou de deux par écran s'il est large, et revient où on lisait. */
  protected layout(): void {
    const target = this.document();
    const view = target?.defaultView;
    const sheet = this.sheet;

    if (!view?.innerWidth || !target?.body || !sheet?.isConnected) return;

    const { innerWidth: width, innerHeight: height } = view;
    const { paper, ink } = THEMES[this.theme()];

    sheet.textContent = `
      html { font-size: ${this.size()}% !important; height: 100% !important; margin: 0 !important; overflow: hidden !important; background: ${paper} !important; scroll-behavior: auto !important; }
      body { background: ${paper} !important; color: ${ink} !important; line-height: 1.65 !important; font-family: Georgia, 'Times New Roman', serif; }
      body * { color: inherit !important; background-color: transparent !important; }`;

    const em = parseFloat(view.getComputedStyle(target.body).fontSize) || 16;
    const columns = width > 1.2 * height && width / 2 >= 20 * em ? 2 : 1;
    // Une ligne garde au plus 38 cadratins, au-delà l'œil perd la suivante.
    const side = Math.max(Math.round(width * 0.03), Math.floor((width / columns - 38 * em) / 2));
    const edge = Math.round(height * 0.06);

    sheet.textContent += `
      body { box-sizing: border-box !important; width: ${width}px !important; max-width: none !important; height: ${height}px !important; margin: 0 !important; padding: ${edge}px ${side}px !important; overflow-wrap: break-word;
        columns: ${columns} ${width / columns - 2 * side}px !important; column-gap: ${2 * side}px !important; column-fill: auto !important; }
      img, svg, video { max-width: 100% !important; max-height: ${height - 2 * edge}px !important; object-fit: contain; break-inside: avoid; }
      img, video { height: auto !important; }
      pre { white-space: pre-wrap !important; }`;

    const pages = Math.max(1, Math.ceil((target.documentElement.scrollWidth - 2) / width));

    // La dernière colonne s'arrête avant le bord : ce repère permet de défiler jusqu'au dernier écran entier.
    sheet.textContent += `
      html::after { content: ''; position: absolute; top: 0; left: ${pages * width - 1}px; width: 1px; height: 1px; }`;
    this.pages.set(pages);
    this.scrollTo(Math.min(pages - 1, Math.floor(this.fraction() * pages + 1e-6)));
  }

  private show(page: number): void {
    this.scrollTo(page);
    this.fraction.set(page / this.pages());
  }

  private scrollTo(page: number): void {
    const view = this.document()!.defaultView!;

    this.page.set(page);
    view.scrollTo(page * view.innerWidth, 0);
  }

  /** La page où se trouve une ancre ; les vieux livres la nomment par `name`. */
  private pageOf(anchor: string): number | undefined {
    const target = this.document()!;
    const view = target.defaultView!;
    const element = anchor ? (target.getElementById(anchor) ?? target.getElementsByName(anchor)[0]) : undefined;

    return (
      element &&
      Math.max(0, Math.min(this.pages() - 1, Math.floor((element.getBoundingClientRect().left + view.scrollX) / view.innerWidth)))
    );
  }

  private followLink(element: Element | null | undefined): 'none' | 'followed' | 'outside' {
    const link = element?.closest('a');
    const href = link?.getAttribute('href') ?? link?.getAttribute('xlink:href');

    if (!href) return 'none';

    const target = targetOf(href, chapterPath(this.chapters()[this.chapter()]), this.chapters());

    if (!target) return 'outside';
    this.go(target.chapter, target.anchor);

    return 'followed';
  }
}
