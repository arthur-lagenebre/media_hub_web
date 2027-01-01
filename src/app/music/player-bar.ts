import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { clock } from '../item/item';
import { Cover } from '../media/cover';
import { AudioPlayer } from './audio-player';

/** La barre de la musique, en bas du cadre tant qu'une file est ouverte. */
@Component({
  selector: 'app-player-bar',
  imports: [Cover, RouterLink],
  styleUrl: './player-bar.css',
  template: `
    @if (audio.track(); as track) {
      <section aria-label="Lecteur de musique" data-kind="music">
        <a class="track" [routerLink]="['/titre', track.item]">
          <app-cover [sources]="[track.cover]" [title]="track.album" [width]="160" />
          <span>
            <strong>{{ track.title }}</strong>
            {{ track.artist }}
          </span>
        </a>

        <div class="buttons">
          <button type="button" aria-label="Piste précédente" (click)="audio.step(-1)">⏮&#xFE0E;</button>
          <button type="button" class="toggle" (click)="audio.toggle()">{{ audio.paused() ? 'Lecture' : 'Pause' }}</button>
          <button type="button" aria-label="Piste suivante" [disabled]="audio.index() + 1 >= audio.queue().length" (click)="audio.step(1)">
            ⏭&#xFE0E;
          </button>
        </div>

        <div class="seek">
          <span>{{ clock(audio.position()) }}</span>
          <input
            type="range"
            min="0"
            step="1"
            aria-label="Position"
            [max]="audio.duration()"
            [value]="audio.position()"
            [attr.aria-valuetext]="clock(audio.position())"
            (input)="audio.seek($any($event.target).valueAsNumber)"
          />
          <span>{{ clock(audio.duration()) }}</span>
        </div>

        <label>
          Volume
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            [value]="audio.volume()"
            (input)="audio.setVolume($any($event.target).valueAsNumber)"
          />
        </label>
        <span>{{ audio.index() + 1 }} / {{ audio.queue().length }}</span>
        <button type="button" (click)="audio.stop()">Fermer</button>
        <p role="status">{{ audio.notice() }}</p>
      </section>
    }
  `,
})
export class PlayerBar {
  protected readonly audio = inject(AudioPlayer);
  protected readonly clock = clock;
}
