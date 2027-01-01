import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, timeout } from 'rxjs';
import { errorMessage } from '../api/api-error';
import type { PlayOrder, PlayPlan, ProgressReport, StateView, StreamStart } from '../api/types';
import { clock } from '../item/item';
import { MediaUrls } from '../media/media-url';
import { AudioPlayer } from '../music/audio-player';
import { HubState } from '../shell/hub-state';
import { abilities, headingOf, within } from './player';

const IDLE_AFTER = 4000;
const REPORT_EVERY = 10_000;
/** En dessous, l'API ne propose pas de reprendre : rien à enregistrer. */
const WORTH_KEEPING = 20;
const CUT_BEFORE_END = 30;

/** Le lecteur vidéo. L'API choisit comment lire ; un flux converti ne s'avance pas, il se redemande à partir d'un autre instant. */
@Component({
  selector: 'app-player-page',
  styleUrl: './player-page.css',
  host: {
    '[class.idle]': 'idle()',
    '(document:keydown)': 'onKey($event)',
    '(document:visibilitychange)': 'onHidden()',
    '(pointermove)': 'wake()',
    '(pointerdown)': 'wake()',
  },
  template: `
    <main>
      <video
        #video
        playsinline
        (click)="toggle()"
        (dblclick)="toggleFullscreen()"
        (loadedmetadata)="onMetadata()"
        (timeupdate)="onTime()"
        (waiting)="waiting.set(true)"
        (playing)="waiting.set(false); wake()"
        (canplay)="waiting.set(false)"
        (play)="paused.set(false)"
        (pause)="onPause()"
        (ended)="onEnded()"
        (volumechange)="onVolume()"
        (error)="onError()"
      ></video>
      <div #cues class="cues"></div>

      @if (failure(); as failure) {
        <div class="failure" role="alert">
          <h1>Lecture impossible</h1>
          <p>{{ failure }}</p>
          <div class="row">
            <button type="button" (click)="retry()">Réessayer</button>
            <button type="button" (click)="exit()">Retour</button>
          </div>
        </div>
      } @else {
        <p class="notice" role="status">{{ notice() || (waiting() ? 'Chargement…' : '') }}</p>

        <div class="controls">
          <div class="row">
            <button type="button" (click)="exit()">Retour</button>
            <div class="heading">
              <h1>{{ heading().title }}</h1>
              <p>{{ heading().detail }}</p>
            </div>
          </div>

          @if (plan(); as plan) {
            <div class="bottom">
              <div class="row">
                <span>{{ clock(shown()) }}</span>
                <input
                  class="seek"
                  type="range"
                  min="0"
                  step="1"
                  aria-label="Position"
                  [max]="plan.duration"
                  [value]="shown()"
                  [attr.aria-valuetext]="clock(shown())"
                  (input)="aimAt($any($event.target).valueAsNumber)"
                />
                <span>{{ clock(plan.duration) }}</span>
              </div>
              <div class="row">
                <button type="button" class="play" (click)="toggle()">{{ paused() ? 'Lecture' : 'Pause' }}</button>
                <button type="button" aria-label="Reculer de 10 secondes" (click)="aimAt(shown() - 10)">−10 s</button>
                <button type="button" aria-label="Avancer de 10 secondes" (click)="aimAt(shown() + 10)">+10 s</button>
                <label>
                  Volume
                  <input
                    #volumeBar
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    [value]="volume()"
                    (input)="setVolume($any($event.target).valueAsNumber)"
                  />
                </label>
                <span class="space"></span>
                @if (plan.audio.length > 1) {
                  <label>
                    Audio
                    <select (change)="chooseAudio(+$any($event.target).value)">
                      @for (track of plan.audio; track track.index) {
                        <option [value]="track.index" [selected]="track.selected">
                          {{ track.label }}{{ track.commentary ? ' (commentaires)' : '' }}
                        </option>
                      }
                    </select>
                  </label>
                }
                @if (texts().length) {
                  <label>
                    Sous-titres
                    <select (change)="sub.set($any($event.target).value)">
                      <option value="" [selected]="!sub()">Aucun</option>
                      @for (track of texts(); track track.id) {
                        <option [value]="track.id" [selected]="track.id === sub()">{{ track.label }}</option>
                      }
                    </select>
                  </label>
                }
                @if (plan.next; as next) {
                  <button type="button" (click)="goNext()">{{ next.saga ? 'Film suivant : ' + next.title : 'Suivant' }}</button>
                }
                <button type="button" (click)="toggleFullscreen()">Plein écran</button>
              </div>
            </div>
          }
        </div>
      }
    </main>
  `,
})
export class PlayerPage {
  private readonly http = inject(HttpClient);
  private readonly urls = inject(MediaUrls);
  private readonly hub = inject(HubState);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly cues = viewChild.required<ElementRef<HTMLElement>>('cues');
  private readonly volumeBar = viewChild<ElementRef<HTMLInputElement>>('volumeBar');

  /** Le fichier à lire, donné par l'adresse de la page. */
  readonly id = input.required<string>();

  protected readonly plan = signal<PlayPlan | null>(null);
  protected readonly failure = signal('');
  protected readonly notice = signal('');
  protected readonly waiting = signal(true);
  protected readonly paused = signal(true);
  protected readonly idle = signal(false);
  protected readonly volume = signal(1);
  protected readonly sub = signal('');
  protected readonly clock = clock;

  /** L'instant du film où commence la source : 0 pour le fichier tel quel, le point de départ d'un flux converti. */
  private readonly base = signal(0);
  private readonly position = signal(0);
  /** L'instant visé, tant que le saut n'est pas fait. */
  private readonly pending = signal<number | null>(null);
  protected readonly shown = computed(() => this.pending() ?? this.position());

  protected readonly heading = computed(() => {
    const plan = this.plan();

    return plan ? headingOf(plan, this.hub.settings()?.hide_spoilers ?? 'all') : { title: '', detail: '' };
  });
  // shortcut: les sous-titres en image (PGS) ne sont pas proposés, à faire quand il faudra lire des remux de Blu-ray.
  protected readonly texts = computed(() => this.plan()?.subs.filter((x) => x.text) ?? []);
  private readonly subPath = computed(() => this.texts().find((x) => x.id === this.sub())?.url);

  private level = 0;
  private audio: number | null = null;
  private done = false;
  /** Change à chaque nouvelle source demandée : une réponse en retard ne remplace pas la dernière. */
  private turn = 0;
  /** Où se placer une fois le fichier ouvert. */
  private opening = 0;
  private idleTimer = 0;
  private seekTimer = 0;
  private noticeTimer = 0;

  constructor() {
    const title = inject(Title);

    inject(AudioPlayer).pause();
    const reports = setInterval(() => {
      if (!this.paused()) this.report()?.subscribe();
    }, REPORT_EVERY);

    effect(() => {
      this.id();
      untracked(() => this.start());
    });
    effect(() => {
      if (this.plan()) title.setTitle(`${this.heading().title} · Médiathèque`);
    });
    effect((onCleanup) => {
      const path = this.subPath();

      if (path) onCleanup(this.showSubtitles(path, this.base()));
    });

    inject(DestroyRef).onDestroy(() => {
      this.turn++;
      clearInterval(reports);
      for (const timer of [this.idleTimer, this.seekTimer, this.noticeTimer]) clearTimeout(timer);

      // Sans source, le navigateur ferme la connexion et le serveur arrête sa conversion.
      const video = this.video().nativeElement;
      video.pause();
      video.removeAttribute('src');
      video.load();
      if (document.fullscreenElement) void document.exitFullscreen();
    });
  }

  /** Avant de quitter la page : la fiche relit la progression aussitôt, elle doit déjà être enregistrée. */
  leave(): Observable<boolean> {
    return (
      this.report()?.pipe(
        timeout(2000),
        map(() => true),
        catchError(() => of(true)),
      ) ?? of(true)
    );
  }

  private start(): void {
    this.plan.set(null);
    this.video().nativeElement.pause();
    this.level = 0;
    this.audio = null;
    this.done = false;
    this.sub.set('');
    this.position.set(0);
    this.open();
  }

  /** Demande le plan de lecture, puis part de `at`, ou d'où le compte s'était arrêté. */
  private open(at?: number): void {
    const turn = ++this.turn;
    const first = at === undefined;
    const order: PlayOrder = {
      caps: abilities((x) => !!this.video().nativeElement.canPlayType(x), matchMedia('(dynamic-range: high)').matches, this.level),
      audio: this.audio,
    };

    clearTimeout(this.seekTimer);
    this.pending.set(null);
    this.failure.set('');
    this.waiting.set(true);
    this.http.post<PlayPlan>(`/api/play/${encodeURIComponent(this.id())}`, order).subscribe({
      next: (plan) => {
        if (turn !== this.turn) return;

        this.plan.set(plan);
        if (first) this.sub.set(plan.subs.find((x) => x.selected)?.id ?? '');
        if (plan.warning) this.notify(plan.warning);
        this.playFrom(at ?? plan.resume);
      },
      error: (error: unknown) => {
        if (turn === this.turn) this.failure.set(errorMessage(error));
      },
    });
  }

  private playFrom(at: number): void {
    const plan = this.plan()!;
    const turn = ++this.turn;
    const time = within(at, plan.duration);

    this.position.set(time);
    if (plan.mode !== 'remux' || !time) {
      this.load(plan, time);

      return;
    }

    // Une image recopiée ne part que d'une image clé, parfois bien avant l'instant voulu : c'est de là qu'il faut compter.
    this.waiting.set(true);
    this.http
      .get<StreamStart>(`/api/play/${encodeURIComponent(plan.entry)}/start`, { params: { t: time.toFixed(3) } })
      .pipe(catchError(() => of({ start: time })))
      .subscribe(({ start }) => {
        if (turn === this.turn) this.load(plan, start);
      });
  }

  private load(plan: PlayPlan, at: number): void {
    const video = this.video().nativeElement;

    this.base.set(plan.seekable ? 0 : at);
    this.opening = plan.seekable ? at : 0;
    this.position.set(at);
    video.src = this.urls.of(plan.seekable ? plan.url : `${plan.url}&start=${at.toFixed(3)}`);
    this.play();
  }

  private play(): void {
    // Refusé quand la page s'ouvre sans geste de l'utilisateur : le bouton « Lecture » reste là.
    this.video()
      .nativeElement.play()
      .catch(() => this.waiting.set(false));
  }

  protected toggle(): void {
    if (this.video().nativeElement.paused) this.play();
    else this.video().nativeElement.pause();
  }

  /** Vise un instant ; le saut attend que le geste soit fini, car il peut relancer une conversion. */
  protected aimAt(time: number): void {
    const plan = this.plan();

    if (!plan) return;

    this.pending.set(within(time, plan.duration));
    clearTimeout(this.seekTimer);
    this.seekTimer = window.setTimeout(
      () => {
        const target = this.pending()!;

        this.pending.set(null);
        this.position.set(target);
        if (plan.seekable) this.video().nativeElement.currentTime = target;
        else this.playFrom(target);
      },
      plan.seekable ? 200 : 700,
    );
  }

  protected chooseAudio(index: number): void {
    this.audio = index;
    this.open(this.shown());
  }

  protected retry(): void {
    this.level = 0;
    this.open(this.plan() ? this.shown() : undefined);
  }

  protected setVolume(volume: number): void {
    const video = this.video().nativeElement;

    video.volume = volume;
    video.muted = false;
  }

  protected toggleFullscreen(): void {
    void (document.fullscreenElement ? document.exitFullscreen() : this.host.requestFullscreen()).catch(() => undefined);
  }

  /** Passer à l'épisode suivant vaut « vu » ; passer au film suivant d'une saga ne dit pas qu'on a fini celui-ci. */
  protected goNext(): void {
    const next = this.plan()?.next;

    if (!next) return;

    this.done ||= !next.saga;
    void this.router.navigate(['/lecture', next.id], { replaceUrl: true, state: { fromItem: this.cameFromItem() } });
  }

  protected exit(): void {
    const item = this.plan()?.item;

    if (this.cameFromItem()) this.location.back();
    else void this.router.navigate(item ? ['/titre', item] : ['/'], { replaceUrl: true });
  }

  private cameFromItem(): boolean {
    return !!(this.location.getState() as { fromItem?: boolean } | null)?.fromItem;
  }

  protected onMetadata(): void {
    if (this.opening) this.video().nativeElement.currentTime = this.opening;
    this.opening = 0;
  }

  protected onTime(): void {
    if (this.plan() && !this.opening) this.position.set(this.base() + this.video().nativeElement.currentTime);
  }

  protected onPause(): void {
    this.paused.set(true);
    this.wake();
    this.report()?.subscribe();
  }

  protected onVolume(): void {
    const video = this.video().nativeElement;

    this.volume.set(video.muted ? 0 : video.volume);
  }

  protected onHidden(): void {
    if (document.hidden) this.report()?.subscribe();
  }

  protected onEnded(): void {
    const plan = this.plan();

    if (!plan) return;
    // Un flux converti coupé par le serveur se termine comme un film : loin de la fin, ce n'est pas « vu ».
    if (!plan.seekable && plan.duration - this.position() > CUT_BEFORE_END) {
      this.failure.set('La conversion s’est interrompue.');

      return;
    }

    this.done = true;
    if (plan.next && !plan.next.saga) this.goNext();
    else this.exit();
  }

  /** Le navigateur refuse ce que le plan lui donne : on redemande en annonçant moins. */
  protected onError(): void {
    const plan = this.plan();

    if (!plan) return;
    if (this.level < 2 && plan.mode !== 'transcode') {
      this.level++;
      this.open(this.shown());

      return;
    }

    // La balise vidéo ne dit pas pourquoi : un serveur déjà occupé répond 503.
    const turn = this.turn;
    this.http.get<StateView>('/api/state').subscribe({
      next: (state) => {
        if (turn !== this.turn) return;

        const busy = (state.streams ?? 0) >= (state.max_streams ?? Infinity);
        this.failure.set(busy ? 'Le serveur convertit déjà d’autres vidéos. Réessayez dans un instant.' : 'Le fichier n’a pas pu être lu.');
      },
      error: (error: unknown) => {
        if (turn === this.turn) this.failure.set(errorMessage(error));
      },
    });
  }

  /** Montre les commandes, puis les efface si rien ne bouge pendant la lecture. */
  protected wake(): void {
    this.idle.set(false);
    clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => this.idle.set(!this.paused() && !this.failure()), IDLE_AFTER);
  }

  protected onKey(event: KeyboardEvent): void {
    const target = event.target;

    if (event.ctrlKey || event.metaKey || event.altKey || this.failure()) return;
    this.wake();
    // Une liste ou le volume gardent leurs touches.
    if (target instanceof HTMLSelectElement || target === this.volumeBar()?.nativeElement) return;

    const action = {
      ArrowLeft: () => this.aimAt(this.shown() - 10),
      ArrowRight: () => this.aimAt(this.shown() + 10),
      ' ': target instanceof HTMLButtonElement ? undefined : () => this.toggle(),
      f: () => this.toggleFullscreen(),
      m: () => (this.video().nativeElement.muted = !this.video().nativeElement.muted),
    }[event.key];

    if (!action) return;
    event.preventDefault();
    action();
  }

  private report(): Observable<unknown> | undefined {
    const plan = this.plan();

    if (!plan || (!this.done && this.position() < WORTH_KEEPING)) return undefined;

    const body: ProgressReport = { entry: plan.entry, position: this.position(), duration: plan.duration, done: this.done };

    // `keepalive` : la requête part même si l'onglet se ferme. Un échec n'interrompt pas le film, la suivante le rattrape.
    return this.http.post('/api/progress', body, { keepalive: true }).pipe(catchError(() => of(null)));
  }

  private notify(text: string): void {
    this.notice.set(text);
    clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => this.notice.set(''), 7000);
  }

  /** Le navigateur lit le WebVTT, la page le place : au-dessus des commandes, et décalé du départ d'un flux converti. */
  private showSubtitles(path: string, base: number): () => void {
    const element = document.createElement('track');
    const box = this.cues().nativeElement;

    element.kind = 'subtitles';
    element.src = this.urls.of(path);
    element.onload = () => {
      for (const cue of [...(element.track.cues ?? [])]) {
        // Ramenée à 0, une réplique déjà passée resterait affichée.
        if (cue.endTime <= base) element.track.removeCue(cue);
        else {
          cue.startTime = Math.max(0, cue.startTime - base);
          cue.endTime -= base;
        }
      }
    };
    element.onerror = () => this.notify('Ces sous-titres ne sont pas disponibles.');
    element.track.oncuechange = () =>
      box.replaceChildren(
        ...[...(element.track.activeCues ?? [])].map((cue) => {
          const line = document.createElement('p');
          line.append((cue as VTTCue).getCueAsHTML());

          return line;
        }),
      );
    this.video().nativeElement.append(element);
    element.track.mode = 'hidden';

    return () => {
      element.track.oncuechange = null;
      element.remove();
      box.replaceChildren();
    };
  }
}
