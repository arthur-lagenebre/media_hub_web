import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { errorMessage } from '../api/api-error';
import type { PersonPage as PersonAnswer } from '../api/types';
import { Cover } from '../media/cover';
import { restoreScroll } from '../shell/restore-scroll';
import { datesOf, personFacts } from './person';
import { Results } from './results';

/** La page d'un acteur ou d'un réalisateur : qui il est, et ses titres. Elle a la mise en page d'une fiche, donc ses styles. */
@Component({
  selector: 'app-person-page',
  imports: [Cover, Results],
  styleUrl: '../item/item-page.css',
  template: `
    <main>
      @if (view(); as view) {
        <article>
          <div class="head">
            <app-cover class="poster" [sources]="view.sources" [title]="view.name" [width]="480" />

            <div class="info">
              <h1>{{ view.name }}</h1>
              <p class="detail">{{ view.facts.join(' · ') || 'Aucun titre de la médiathèque.' }}</p>
              @if (view.info?.biography; as biography) {
                <p class="summary">{{ biography }}</p>
              }
              @if (view.dates.length) {
                <dl>
                  @for (date of view.dates; track date.label) {
                    <div>
                      <dt>{{ date.label }}</dt>
                      <dd>{{ date.text }}</dd>
                    </div>
                  }
                </dl>
              }
            </div>
          </div>

          <app-results [results]="view.results" />
        </article>
      } @else if (person.error()) {
        <div class="failure" role="alert">
          <h1>{{ message() }}</h1>
          <button type="button" (click)="person.reload()">Réessayer</button>
        </div>
      } @else {
        <p class="empty" role="status">Chargement…</p>
      }
    </main>
  `,
})
export class PersonPage {
  /** L'API désigne une personne par son nom, donné par l'adresse de la page. */
  readonly name = input.required<string>();

  protected readonly person = httpResource<PersonAnswer>(() => ({ url: '/api/person', params: { name: this.name() } }));
  protected readonly message = computed(() => errorMessage(this.person.error()));

  protected readonly view = computed(() => {
    if (!this.person.hasValue()) return undefined;

    const person = this.person.value();

    return {
      ...person,
      facts: personFacts(person),
      dates: datesOf(person),
      sources: person.info?.photo ? [`/img/person/${person.info.tmdb}`] : [],
    };
  });

  constructor() {
    const title = inject(Title);

    restoreScroll(() => this.person.hasValue());
    effect(() => {
      if (this.person.hasValue()) title.setTitle(`${this.person.value().name} · Médiathèque`);
    });
  }
}
