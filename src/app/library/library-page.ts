import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, input, linkedSignal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../api/api-error';
import type { LibraryPage as LibraryAnswer } from '../api/types';
import { Shelf } from '../home/shelf';
import { HubState } from '../shell/hub-state';
import { restoreScroll } from '../shell/restore-scroll';
import { PAGE_SIZE, countOf, libraryQuery, sortsOf, statesOf } from './library';

const TYPING = 300;

/** La grille d'une bibliothèque. Les filtres vivent dans l'adresse : « Retour » et un favori les retrouvent. */
@Component({
  selector: 'app-library-page',
  imports: [RouterLink, Shelf],
  styleUrl: './library-page.css',
  template: `
    <main>
      @if (error(); as error) {
        <div class="failure" role="alert">
          <h1>{{ error }}</h1>
          <button type="button" (click)="reload()">Réessayer</button>
        </div>
      } @else if (view(); as view) {
        @if (group()) {
          <a class="back" [routerLink]="[]">{{ view.library.label }}</a>
        }
        <h1>{{ group() || view.library.label }}</h1>

        @if (!group()) {
          <div class="tools" role="search">
            <label>
              Chercher
              <input #search type="search" autocomplete="off" [value]="q() ?? ''" (input)="type(search.value)" />
            </label>
            @for (list of view.lists; track list.name) {
              <label>
                {{ list.label }}
                <select (change)="choose(list.name, $any($event.target).value)">
                  @for (option of list.options; track option[0]) {
                    <option [value]="option[0]" [selected]="option[0] === list.value">{{ option[1] }}</option>
                  }
                </select>
              </label>
            }
          </div>
        }

        <p class="count" role="status">{{ answer.isLoading() ? 'Chargement…' : view.count || 'Aucun titre ne correspond.' }}</p>
        <app-shelf
          grid
          [class.stale]="answer.isLoading()"
          [label]="group() || view.library.label"
          [library]="view.library"
          [items]="view.items"
        />

        @if (view.pages > 1) {
          <nav aria-label="Pages">
            @if (current() > 1) {
              <a [routerLink]="[]" [queryParams]="{ page: current() - 1 }" queryParamsHandling="merge">Page précédente</a>
            }
            <span>Page {{ current() }} sur {{ view.pages }}</span>
            @if (current() < view.pages) {
              <a [routerLink]="[]" [queryParams]="{ page: current() + 1 }" queryParamsHandling="merge">Page suivante</a>
            }
          </nav>
        }
      } @else {
        <p class="empty" role="status">Chargement…</p>
      }
    </main>
  `,
})
export class LibraryPage {
  private readonly hub = inject(HubState);
  private readonly router = inject(Router);

  /** Tout vient de l'adresse : la bibliothèque du chemin, les filtres de la requête. */
  readonly id = input.required<string>();
  readonly q = input<string>();
  readonly genre = input<string>();
  readonly section = input<string>();
  readonly sort = input<string>();
  readonly filter = input<string>();
  readonly group = input<string>();
  readonly page = input<string>();

  protected readonly current = computed(() => Math.max(1, Math.trunc(Number(this.page())) || 1));

  /** Attend l'état du serveur : les réglages du compte changent ce que la grille demande. */
  protected readonly answer = httpResource<LibraryAnswer>(() => {
    const state = this.hub.value();

    if (!state) return undefined;

    const kind = state.libraries.find((x) => x.id === this.id())?.kind;
    const filters = {
      ...{ q: this.q(), genre: this.genre(), section: this.section(), sort: this.sort(), filter: this.filter() },
      ...{ group: this.group(), page: this.current() },
    };

    return { url: `/api/library/${encodeURIComponent(this.id())}`, params: libraryQuery(kind, state.settings, filters) };
  });

  /** La dernière grille reçue de cette bibliothèque : elle reste là pendant qu'un filtre se charge. */
  private readonly latest = linkedSignal<{ id: string; fresh?: LibraryAnswer }, LibraryAnswer | undefined>({
    source: () => ({ id: this.id(), fresh: this.answer.hasValue() ? this.answer.value() : undefined }),
    computation: ({ id, fresh }, previous) => fresh ?? (previous?.source.id === id ? previous.value : undefined),
  });

  protected readonly error = computed(() => {
    const error = this.answer.error() ?? this.hub.error();

    return error ? errorMessage(error) : '';
  });

  protected readonly view = computed(() => {
    const page = this.latest();

    if (!page) return undefined;

    const { kind } = page.library;
    const sections = (page.sections ?? []) as [string, number][];
    const counted = (pairs: [string, number][]) => pairs.map(([name, count]) => [name, `${name} (${count})`]);

    return {
      ...page,
      count: countOf(page),
      pages: Math.ceil(page.total / PAGE_SIZE),
      lists: [
        { name: 'section', label: 'Section', value: this.section() ?? '', options: [['', 'Toutes'], ...counted(sections)] },
        {
          name: 'genre',
          label: 'Genre',
          value: this.genre() ?? '',
          options: [['', 'Tous'], ...counted(page.genres as [string, number][])],
        },
        { name: 'sort', label: 'Tri', value: this.sort() ?? '', options: sortsOf(kind) },
        { name: 'filter', label: 'Statut', value: this.filter() ?? '', options: statesOf(kind) },
      ].filter((x) => x.options.length > 1),
    };
  });

  private typing = 0;

  constructor() {
    const title = inject(Title);

    restoreScroll(() => this.answer.hasValue());
    effect(() => {
      const view = this.view();

      if (view) title.setTitle(`${this.group() || view.library.label} · Médiathèque`);
    });
    // Un filtre encore en attente ne doit pas s'appliquer à une autre page.
    effect((onCleanup) => {
      this.id();
      onCleanup(() => clearTimeout(this.typing));
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.typing));
  }

  protected type(q: string): void {
    clearTimeout(this.typing);
    this.typing = window.setTimeout(() => this.choose('q', q), TYPING);
  }

  /** Change un filtre, et revient à la première page. */
  protected choose(name: string, value: string): void {
    void this.router.navigate(['/bibliotheque', this.id()], {
      queryParams: { [name]: value || null, page: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected reload(): void {
    if (this.hub.error()) this.hub.reload();
    else this.answer.reload();
  }
}
