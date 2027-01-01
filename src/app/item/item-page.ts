import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../api/api-error';
import type { ItemPage as ItemAnswer } from '../api/types';
import { Shelf } from '../home/shelf';
import { Cover } from '../media/cover';
import { HubState } from '../shell/hub-state';
import { creditsOf, entryView, factsOf, groupsOf, playOf } from './item';

/** La fiche d'un film, d'une série, d'un album ou d'une série de livres. */
@Component({
  selector: 'app-item-page',
  imports: [Cover, RouterLink, Shelf],
  styleUrl: './item-page.css',
  template: `
    <main>
      @if (view(); as view) {
        <article [attr.data-kind]="view.library.kind">
          <div class="head">
            <app-cover class="poster" [sources]="[view.cover]" [title]="view.title" [width]="480" />

            <div class="info">
              <h1>{{ view.title }}</h1>
              <p class="detail">{{ view.facts.join(' · ') }}</p>
              @if (view.film?.done) {
                <p>Vu</p>
              } @else if (view.film?.ratio) {
                <progress [value]="view.film!.ratio" [attr.aria-label]="'Progression de ' + view.title"></progress>
              }
              @if (view.play; as play) {
                <a class="play" [routerLink]="['/lecture', play.id]" [state]="{ fromItem: true }">{{ play.label }}</a>
              }
              @if (view.summary) {
                <p class="summary">{{ view.summary }}</p>
              }
              @if (view.credits.length) {
                <dl>
                  @for (credit of view.credits; track credit.label) {
                    <div>
                      <dt>{{ credit.label }}</dt>
                      <dd>{{ credit.text }}</dd>
                    </div>
                  }
                </dl>
              }
              @if (view.links?.length) {
                <ul class="links">
                  @for (link of view.links; track link.url) {
                    <li>
                      <a [href]="link.url" target="_blank" rel="noopener noreferrer">{{ link.label }}</a>
                    </li>
                  }
                </ul>
              }
            </div>
          </div>

          @for (group of view.groups; track group.title) {
            <details [open]="group.open">
              <summary>
                <h2>{{ group.title }}</h2>
              </summary>
              <ul>
                @for (entry of group.entries; track entry.id) {
                  <li class="entry">
                    @if (entry.sources.length) {
                      <app-cover [sources]="entry.sources" [title]="entry.title" />
                    }
                    <div class="text">
                      <h3>
                        @if (view.play) {
                          <a [routerLink]="['/lecture', entry.id]" [state]="{ fromItem: true }">{{ entry.title }}</a>
                        } @else {
                          {{ entry.title }}
                        }
                      </h3>
                      @if (entry.summary) {
                        <p>{{ entry.summary }}</p>
                      }
                      @if (entry.ratio) {
                        <progress [value]="entry.ratio" [attr.aria-label]="'Progression de ' + entry.title"></progress>
                      }
                    </div>
                    <p class="detail">{{ entry.detail }}</p>
                    @if (entry.done) {
                      <p class="done">{{ view.type === 'series' ? 'Lu' : view.type === 'album' ? 'Écouté' : 'Vu' }}</p>
                    }
                  </li>
                }
              </ul>
            </details>
          }

          @if (view.sagas.length) {
            <section aria-labelledby="sagas">
              <h2 id="sagas">Dans la même saga</h2>
              @for (saga of view.sagas; track saga.name) {
                <app-shelf [label]="saga.name" [library]="view.library" [items]="saga.films" />
              }
            </section>
          }
        </article>
      } @else if (item.error()) {
        <div class="failure" role="alert">
          <h1>{{ message() }}</h1>
          <button type="button" (click)="item.reload()">Réessayer</button>
        </div>
      } @else {
        <p class="empty" role="status">Chargement…</p>
      }
    </main>
  `,
})
export class ItemPage {
  private readonly hub = inject(HubState);

  /** Donné par l'adresse de la page. */
  readonly id = input.required<string>();

  protected readonly item = httpResource<ItemAnswer>(() => `/api/item/${encodeURIComponent(this.id())}`);
  protected readonly message = computed(() => errorMessage(this.item.error()));

  protected readonly view = computed(() => {
    if (!this.item.hasValue()) return undefined;

    const item = this.item.value();
    // Tant que les réglages du compte ne sont pas là, tout ce qu'ils peuvent masquer l'est.
    const hiding = this.hub.settings()?.hide_spoilers ?? 'all';

    const mayPlay = this.hub.libraries().some((x) => x.id === item.library.id && x.play);

    return {
      ...item,
      play: mayPlay ? playOf(item) : undefined,
      facts: factsOf(item),
      credits: creditsOf(item),
      film: item.type === 'movie' && item.entries.length === 1 ? entryView(item.entries[0], item, hiding) : undefined,
      groups: groupsOf(item, hiding),
      sagas: item.sagas?.filter((x) => x.films.length > 1) ?? [],
    };
  });

  constructor() {
    const title = inject(Title);

    effect(() => {
      if (this.item.hasValue()) title.setTitle(`${this.item.value().title} · Médiathèque`);
    });
  }
}
