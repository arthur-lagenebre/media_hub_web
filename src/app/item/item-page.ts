import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input, linkedSignal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../api/api-error';
import type { ItemPage as ItemAnswer, ItemSeenChange, RatingChange, SeenChange } from '../api/types';
import { Shelf } from '../home/shelf';
import { Cover } from '../media/cover';
import { AudioPlayer, type Track } from '../music/audio-player';
import { HubState } from '../shell/hub-state';
import { restoreScroll } from '../shell/restore-scroll';
import { artistsOf, creditsOf, entryView, factsOf, groupsOf, isDone, playOf, tracksOf } from './item';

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
              <div class="actions">
                @if (view.play; as play) {
                  <a class="play" [routerLink]="play.link" [state]="{ fromItem: true }">{{ play.label }}</a>
                } @else if (view.tracks.length) {
                  <button type="button" class="play" (click)="audio.play(view.tracks)">Écouter</button>
                }
                @if (view.type !== 'album' && view.entries.length) {
                  <button type="button" (click)="markItem(!view.done, view.entries.length)">
                    {{ view.entries.length > 1 ? 'Tout marquer' : 'Marquer' }} comme {{ view.done ? 'non ' : '' }}{{ view.word }}
                  </button>
                }
              </div>
              @if (view.type === 'movie' || view.type === 'show') {
                <div class="actions" role="group" aria-label="Mon avis">
                  @for (choice of ratings; track choice.value) {
                    <button
                      type="button"
                      [attr.aria-pressed]="view.rating === choice.value"
                      (click)="rate(view.rating === choice.value ? null : choice.value)"
                    >
                      {{ choice.label }}
                    </button>
                  }
                </div>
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
              @if (group.season !== undefined) {
                <button type="button" (click)="markItem(!group.done, group.entries.length, group.season)">
                  Marquer la saison comme {{ group.done ? 'non ' : '' }}vue
                </button>
              }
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
                    @if (view.type !== 'album') {
                      <button
                        type="button"
                        [class.done]="entry.done"
                        [attr.aria-label]="
                          entry.done
                            ? view.seen + ' : ' + entry.title + '. Marquer comme non ' + view.word
                            : 'Marquer ' + view.word + ' : ' + entry.title
                        "
                        (click)="markEntry(entry.id, !entry.done)"
                      >
                        {{ entry.done ? view.seen : 'Marquer ' + view.word }}
                      </button>
                    } @else if (entry.done) {
                      <p class="done">Écouté</p>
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
          @if (problem()) {
            <p class="problem" role="alert">{{ problem() }}</p>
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
  private readonly http = inject(HttpClient);
  private readonly hub = inject(HubState);
  protected readonly audio = inject(AudioPlayer);

  /** Donné par l'adresse de la page. */
  readonly id = input.required<string>();

  /** Une longue distribution repousserait les épisodes hors de l'écran. */
  protected readonly fewPeople = 8;
  protected readonly wholeCast = linkedSignal({ source: this.id, computation: () => false });

  protected readonly ratings = [
    { value: 'up', label: 'J’aime' },
    { value: 'mid', label: 'Bof' },
    { value: 'down', label: 'Je n’aime pas' },
  ] as const;
  /** Pourquoi le dernier changement n'a pas été enregistré. */
  protected readonly problem = linkedSignal({ source: this.id, computation: () => '' });

  protected readonly item = httpResource<ItemAnswer>(() => `/api/item/${encodeURIComponent(this.id())}`);
  protected readonly message = computed(() => errorMessage(this.item.error()));

  /** Le fichier où reprendre à l'ouverture de la fiche : marquer une saison vue ne doit pas la refermer sous le doigt. */
  private readonly opening = linkedSignal<{ id: string; item?: ItemAnswer }, string | null | undefined>({
    source: () => ({ id: this.id(), item: this.item.hasValue() ? this.item.value() : undefined }),
    computation: ({ id, item }, previous) => (previous?.source.id === id && previous.source.item ? previous.value : item?.resume),
  });

  protected readonly view = computed(() => {
    if (!this.item.hasValue()) return undefined;

    const item = this.item.value();
    // Tant que les réglages du compte ne sont pas là, tout ce qu'ils peuvent masquer l'est.
    const hiding = this.hub.settings()?.hide_spoilers ?? 'all';

    const mayPlay = this.hub.mayPlay(item.library.id);

    return {
      ...item,
      mayPlay,
      done: isDone(item.entries),
      word: item.type === 'series' ? 'lu' : 'vu',
      seen: item.type === 'series' ? 'Lu' : 'Vu',
      play: mayPlay ? playOf(item) : undefined,
      tracks: mayPlay ? tracksOf(item) : [],
      artists: artistsOf(item),
      facts: factsOf(item),
      credits: creditsOf(item),
      film: item.type === 'movie' && item.entries.length === 1 ? entryView(item.entries[0], item, hiding) : undefined,
      groups: groupsOf({ ...item, resume: this.opening() ?? null }, hiding),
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

  protected markEntry(id: string, done: boolean): void {
    this.save(`/api/entry/${encodeURIComponent(id)}/seen`, { done } satisfies SeenChange);
  }

  /** Marque tout le titre, ou une saison. Plusieurs fichiers d'un coup ne se rattrapent pas : on demande d'abord. */
  protected markItem(done: boolean, count: number, season?: number): void {
    const consequence = done ? 'Les positions de lecture en cours seront perdues.' : 'Leur progression sera effacée.';

    if (count > 1 && !confirm(`Changer ${count} fichiers d’un coup ? ${consequence}`)) return;
    this.save(`/api/item/${encodeURIComponent(this.id())}/seen`, { done, season } satisfies ItemSeenChange);
  }

  protected rate(rating: RatingChange['rating']): void {
    this.save(`/api/item/${encodeURIComponent(this.id())}/rating`, { rating } satisfies RatingChange);
  }

  /** La fiche relue dit ce que l'API a gardé, et le fichier à lire ensuite. */
  private save(url: string, change: object): void {
    this.http.post(url, change).subscribe({
      next: () => {
        this.problem.set('');
        this.item.reload();
      },
      error: (error: unknown) => this.problem.set(errorMessage(error)),
    });
  }

  protected playTrack(tracks: readonly Track[], id: string): void {
    this.audio.play(
      tracks,
      tracks.findIndex((x) => x.id === id),
    );
  }
}
