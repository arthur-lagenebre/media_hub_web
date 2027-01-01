import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input, linkedSignal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../api/api-error';
import type { ItemPage as ItemAnswer } from '../api/types';
import { Shelf } from '../home/shelf';
import { Cover } from '../media/cover';
import { AudioPlayer, type Track } from '../music/audio-player';
import { HubState } from '../shell/hub-state';
import { restoreScroll } from '../shell/restore-scroll';
import { artistsOf, creditsOf, entryView, factsOf, groupsOf, playOf, tracksOf } from './item';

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
                <a class="play" [routerLink]="play.link" [state]="{ fromItem: true }">{{ play.label }}</a>
              } @else if (view.tracks.length) {
                <button type="button" class="play" (click)="audio.play(view.tracks)">Écouter</button>
              }
              @if (view.summary) {
                <p class="summary">{{ view.summary }}</p>
              }
              @if (view.credits.length || view.artists.length) {
                <dl>
                  @if (view.artists.length) {
                    <div>
                      <dt>{{ view.artists.length > 1 ? 'Artistes' : 'Artiste' }}</dt>
                      @for (artist of view.artists; track $index) {
                        <dd>
                          @if (artist.id) {
                            <a class="artist" [routerLink]="['/artiste', view.library.id, artist.id]">{{ artist.name }}</a>
                          } @else {
                            {{ artist.name }}
                          }
                        </dd>
                      }
                    </div>
                  }
                  @for (credit of view.credits; track credit.label) {
                    <div>
                      <dt>{{ credit.label }}</dt>
                      @if (credit.people) {
                        <dd>
                          <ul class="people">
                            @for (person of wholeCast() ? credit.people : credit.people.slice(0, fewPeople); track $index) {
                              <li>
                                <a [routerLink]="['/personne', person.name]">{{ person.name }}</a>
                                @if (person.role) {
                                  <span class="detail">{{ person.role }}</span>
                                }
                              </li>
                            }
                          </ul>
                          @if (credit.people.length > fewPeople) {
                            <button type="button" [attr.aria-expanded]="wholeCast()" (click)="wholeCast.set(!wholeCast())">
                              {{ wholeCast() ? 'Voir moins' : 'Voir les ' + credit.people.length + ' noms' }}
                            </button>
                          }
                        </dd>
                      } @else {
                        <dd>{{ credit.text }}</dd>
                      }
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
                        @if (view.mayPlay && entry.link) {
                          <a [routerLink]="entry.link" [state]="{ fromItem: true }">{{ entry.title }}</a>
                        } @else if (view.tracks.length) {
                          <button
                            type="button"
                            class="track"
                            [attr.aria-current]="audio.track()?.id === entry.id || null"
                            (click)="playTrack(view.tracks, entry.id)"
                          >
                            {{ entry.title }}
                          </button>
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
  protected readonly audio = inject(AudioPlayer);

  /** Donné par l'adresse de la page. */
  readonly id = input.required<string>();

  /** Une longue distribution repousserait les épisodes hors de l'écran. */
  protected readonly fewPeople = 8;
  protected readonly wholeCast = linkedSignal({ source: this.id, computation: () => false });

  protected readonly item = httpResource<ItemAnswer>(() => `/api/item/${encodeURIComponent(this.id())}`);
  protected readonly message = computed(() => errorMessage(this.item.error()));

  protected readonly view = computed(() => {
    if (!this.item.hasValue()) return undefined;

    const item = this.item.value();
    // Tant que les réglages du compte ne sont pas là, tout ce qu'ils peuvent masquer l'est.
    const hiding = this.hub.settings()?.hide_spoilers ?? 'all';

    const mayPlay = this.hub.mayPlay(item.library.id);

    return {
      ...item,
      mayPlay,
      play: mayPlay ? playOf(item) : undefined,
      tracks: mayPlay ? tracksOf(item) : [],
      artists: artistsOf(item),
      facts: factsOf(item),
      credits: creditsOf(item),
      film: item.type === 'movie' && item.entries.length === 1 ? entryView(item.entries[0], item, hiding) : undefined,
      groups: groupsOf(item, hiding),
      sagas: item.sagas?.filter((x) => x.films.length > 1) ?? [],
    };
  });

  constructor() {
    const title = inject(Title);

    restoreScroll(() => this.item.hasValue());
    effect(() => {
      if (this.item.hasValue()) title.setTitle(`${this.item.value().title} · Médiathèque`);
    });
  }

  protected playTrack(tracks: readonly Track[], id: string): void {
    this.audio.play(
      tracks,
      tracks.findIndex((x) => x.id === id),
    );
  }
}
