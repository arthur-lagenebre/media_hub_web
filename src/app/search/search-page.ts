import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, linkedSignal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../api/api-error';
import type { SearchPage as SearchAnswer } from '../api/types';
import { counted } from '../item/item';
import { restoreScroll } from '../shell/restore-scroll';
import { Results } from './results';

const TYPING = 300;
/** En dessous, l'API ne cherche pas. */
const SHORTEST = 2;

/** La recherche dans toutes les bibliothèques. Le texte vit dans l'adresse : « Retour » retrouve les résultats. */
@Component({
  selector: 'app-search-page',
  imports: [Results, RouterLink],
  styleUrl: './search-page.css',
  template: `
    <main>
      <h1>Recherche</h1>
      <div class="field" role="search">
        <label for="q">Un titre, un artiste, une saga, un acteur…</label>
        <input #field id="q" type="search" autocomplete="off" [value]="q() ?? ''" (input)="type(field.value)" />
      </div>

      @if (answer.error(); as error) {
        <div class="problem" role="alert">
          <p>{{ message(error) }}</p>
          <button type="button" (click)="answer.reload()">Réessayer</button>
        </div>
      } @else {
        <p class="count" role="status">{{ status() }}</p>

        @if (found(); as found) {
          <div [class.stale]="answer.isLoading()">
            @if (found.people.length) {
              <section aria-labelledby="personnes">
                <h2 id="personnes">Personnes</h2>
                <ul class="people">
                  @for (person of found.people; track person.name) {
                    <li>
                      <a [routerLink]="['/personne', person.name]">{{ person.name }}</a>
                      <span>{{ titles(person.titles) }}</span>
                    </li>
                  }
                </ul>
              </section>
            }
            <app-results [results]="found.results" [q]="text()" />
          </div>
        }
      }
    </main>
  `,
})
export class SearchPage {
  private readonly router = inject(Router);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  /** Le texte cherché, donné par l'adresse de la page. */
  readonly q = input<string>();

  protected readonly text = computed(() => (this.q() ?? '').trim());
  protected readonly answer = httpResource<SearchAnswer>(() =>
    this.text().length < SHORTEST ? undefined : { url: '/api/search', params: { q: this.text() } },
  );

  /** Les derniers résultats reçus : ils restent là pendant que les suivants arrivent, et partent quand le texte s'efface. */
  protected readonly found = linkedSignal<{ short: boolean; fresh?: SearchAnswer }, SearchAnswer | undefined>({
    source: () => ({ short: this.text().length < SHORTEST, fresh: this.answer.hasValue() ? this.answer.value() : undefined }),
    computation: ({ short, fresh }, previous) => (short ? undefined : (fresh ?? previous?.value)),
  });

  protected readonly status = computed(() => {
    if (this.text().length < SHORTEST) return 'Tapez au moins deux lettres.';
    if (this.answer.isLoading()) return 'Recherche…';

    const found = this.found();

    return found && !found.results.length && !found.people.length ? `Rien ne correspond à « ${this.text()} ».` : '';
  });

  protected readonly message = errorMessage;
  private typing = 0;

  constructor() {
    restoreScroll(() => this.answer.hasValue());
    // Au retour d'une fiche, le texte est là : le focus ferait remonter la page et ouvrirait le clavier.
    afterNextRender(() => {
      if (!this.q()) this.field().nativeElement.focus();
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.typing));
  }

  protected titles(count: number): string {
    return counted(count, 'titre');
  }

  protected type(q: string): void {
    clearTimeout(this.typing);
    this.typing = window.setTimeout(() => {
      void this.router.navigate(['/recherche'], { queryParams: { q: q || null }, replaceUrl: true });
    }, TYPING);
  }
}
