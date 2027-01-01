import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { errorMessage } from '../api/api-error';
import type { ArtistPage as ArtistAnswer } from '../api/types';
import { Shelf } from '../home/shelf';
import { Cover } from '../media/cover';
import { HubState } from '../shell/hub-state';
import { restoreScroll } from '../shell/restore-scroll';
import { artistFacts, membersOf } from './artist';
import { AudioPlayer } from './audio-player';

/** La page d'un artiste : qui il est, et ses albums. Elle a la mise en page d'une fiche, donc ses styles. */
@Component({
  selector: 'app-artist-page',
  imports: [Cover, Shelf],
  styleUrl: '../item/item-page.css',
  template: `
    <main>
      @if (view(); as view) {
        <article data-kind="music">
          <div class="head">
            <app-cover class="poster" [sources]="view.sources" [title]="view.name" [width]="480" />

            <div class="info">
              <h1>{{ view.name }}</h1>
              <p class="detail">{{ view.facts.join(' · ') }}</p>
              @if (view.mayPlay && view.tracks.length) {
                <button type="button" class="play" (click)="audio.play(view.tracks)">Tout écouter</button>
              }
              @if (view.summary) {
                <p class="summary">{{ view.summary }}</p>
              }
              @if (view.members.length) {
                <dl>
                  @for (group of view.members; track group.label) {
                    <div>
                      <dt>{{ group.label }}</dt>
                      <dd>{{ group.text }}</dd>
                    </div>
                  }
                </dl>
              }
              @if (view.info?.links?.length) {
                <ul class="links">
                  @for (link of view.info!.links; track link.url) {
                    <li>
                      <a [href]="link.url" target="_blank" rel="noopener noreferrer">{{ link.label }}</a>
                    </li>
                  }
                </ul>
              }
            </div>
          </div>

          @if (view.albums.length) {
            <section aria-labelledby="albums">
              <h2 id="albums">Albums</h2>
              <app-shelf grid label="Albums" [library]="view.library" [items]="view.albums" />
            </section>
          }
          @if (view.collaborations.length) {
            <section aria-labelledby="collaborations">
              <h2 id="collaborations">Collaborations</h2>
              <app-shelf grid label="Collaborations" [library]="view.library" [items]="view.collaborations" />
            </section>
          }
        </article>
      } @else if (artist.error()) {
        <div class="failure" role="alert">
          <h1>{{ message() }}</h1>
          <button type="button" (click)="artist.reload()">Réessayer</button>
        </div>
      } @else {
        <p class="empty" role="status">Chargement…</p>
      }
    </main>
  `,
})
export class ArtistPage {
  private readonly hub = inject(HubState);
  protected readonly audio = inject(AudioPlayer);

  /** La bibliothèque et l'artiste, donnés par l'adresse de la page. */
  readonly library = input.required<string>();
  readonly id = input.required<string>();

  protected readonly artist = httpResource<ArtistAnswer>(
    () => `/api/artist/${encodeURIComponent(this.library())}/${encodeURIComponent(this.id())}`,
  );
  protected readonly message = computed(() => errorMessage(this.artist.error()));

  protected readonly view = computed(() => {
    if (!this.artist.hasValue()) return undefined;

    const artist = this.artist.value();

    return {
      ...artist,
      mayPlay: this.hub.mayPlay(artist.library.id),
      facts: artistFacts(artist),
      members: membersOf(artist),
      summary: artist.info?.summary || artist.info?.wiki?.extract,
      sources: [artist.image, (artist.albums[0] ?? artist.collaborations[0])?.cover],
    };
  });

  constructor() {
    const title = inject(Title);

    restoreScroll(() => this.artist.hasValue());
    effect(() => {
      if (this.artist.hasValue()) title.setTitle(`${this.artist.value().name} · Médiathèque`);
    });
  }
}
