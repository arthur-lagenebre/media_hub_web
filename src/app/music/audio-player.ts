import { HttpClient } from '@angular/common/http';
import { Service, computed, effect, inject, signal } from '@angular/core';
import type { ArtistTrack, ProgressReport } from '../api/types';
import { MediaUrls } from '../media/media-url';
import { Session } from '../session/session';

export type Track = Pick<ArtistTrack, 'id' | 'title' | 'artist' | 'album' | 'item' | 'cover'>;

/** La musique en cours et sa file. Un service, pas un composant : elle continue d'une page à l'autre. */
// shortcut: la piste suivante ne se charge qu'à la fin de la précédente, d'où un court silence ; à précharger si des albums enchaînés en souffrent.
@Service()
export class AudioPlayer {
  private readonly http = inject(HttpClient);
  private readonly urls = inject(MediaUrls);
  private readonly session = inject(Session);
  private readonly audio = new Audio();

  readonly queue = signal<readonly Track[]>([]);
  readonly index = signal(0);
  readonly track = computed<Track | undefined>(() => this.queue()[this.index()]);
  readonly paused = signal(true);
  readonly position = signal(0);
  readonly duration = signal(0);
  readonly volume = signal(1);
  readonly notice = signal('');

  constructor() {
    const { audio } = this;

    audio.addEventListener('play', () => this.paused.set(false));
    audio.addEventListener('pause', () => this.paused.set(true));
    audio.addEventListener('timeupdate', () => this.position.set(audio.currentTime));
    audio.addEventListener('durationchange', () => this.duration.set(Number.isFinite(audio.duration) ? audio.duration : 0));
    audio.addEventListener('ended', () => {
      this.report();
      this.step(1);
    });
    audio.addEventListener('error', () => {
      const unreadable = `Cette piste ne se lit pas : ${this.track()?.title}`;

      // Sans cela, la dernière piste de la file semblerait jouer encore.
      audio.pause();
      this.step(1);
      this.notice.set(unreadable);
    });
    navigator.mediaSession?.setActionHandler('previoustrack', () => this.step(-1));
    navigator.mediaSession?.setActionHandler('nexttrack', () => this.step(1));

    effect(() => {
      if (!this.session.isOpen()) this.stop();
    });
  }

  play(tracks: readonly Track[], index = 0): void {
    this.queue.set(tracks);
    this.load(index);
  }

  /** Passe à une piste voisine ; au bout de la file, la musique s'arrête là. */
  step(by: 1 | -1): void {
    const index = this.index() + by;

    if (index >= 0 && index < this.queue().length) this.load(index);
    else if (by < 0) this.seek(0);
  }

  toggle(): void {
    if (this.audio.paused) this.start();
    else this.audio.pause();
  }

  pause(): void {
    this.audio.pause();
  }

  seek(time: number): void {
    this.audio.currentTime = time;
  }

  setVolume(volume: number): void {
    this.audio.volume = volume;
    this.volume.set(volume);
  }

  stop(): void {
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.queue.set([]);
    this.notice.set('');
  }

  private load(index: number): void {
    this.index.set(index);
    this.position.set(0);
    this.duration.set(0);
    this.notice.set('');

    const track = this.track()!;

    this.audio.src = this.urls.of(`/media/${track.id}/file`);
    this.start();
    if (navigator.mediaSession) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist, album: track.album });
    }
  }

  private start(): void {
    // Refusé par le navigateur, ou remplacé par une autre piste : le bouton « Lecture » dit l'état réel.
    this.audio.play().catch(() => undefined);
  }

  /** Une piste finie compte comme écoutée ; la musique n'a pas de reprise, rien d'autre à enregistrer. */
  private report(): void {
    const body: ProgressReport = { entry: this.track()!.id, position: this.duration(), duration: this.duration(), done: true };

    this.http.post('/api/progress', body).subscribe({ error: () => undefined });
  }
}
