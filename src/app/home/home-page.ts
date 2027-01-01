import { httpResource } from '@angular/common/http';
import { ViewportScroller } from '@angular/common';
import { Component, afterRenderEffect, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink, Scroll } from '@angular/router';
import { filter } from 'rxjs';
import { errorMessage } from '../api/api-error';
import type { HomePage as HomeAnswer } from '../api/types';
import { Cover } from '../media/cover';
import { HubState } from '../shell/hub-state';
import { resumeView } from './cards';
import { Shelf } from './shelf';

@Component({
  selector: 'app-home-page',
  imports: [Cover, RouterLink, Shelf],
  styleUrl: './home-page.css',
  template: `
    <main>
      @if (home.hasValue()) {
        @if (resumes().length) {
          <section aria-labelledby="reprendre">
            <h1 id="reprendre">Reprendre</h1>
            <ul class="resumes">
              @for (card of resumes(); track card.id) {
                <li>
                  <a class="card-link" [routerLink]="card.link">
                    <app-cover [sources]="card.sources" [title]="card.title" [width]="480" />
                    @if (card.ratio) {
                      <progress [value]="card.ratio" [attr.aria-label]="'Progression de ' + card.title"></progress>
                    }
                    <p class="title">{{ card.title }}</p>
                    <p class="detail">{{ card.detail }}</p>
                  </a>
                </li>
              }
            </ul>
          </section>
        } @else {
          <h1 class="unseen">Accueil</h1>
        }

        @for (library of home.value().libraries; track library.id) {
          <section [id]="library.id" [attr.aria-labelledby]="library.id + '-titre'">
            <h2 [id]="library.id + '-titre'">
              {{ library.label }} <span>{{ library.count }}</span>
            </h2>

            @if (!library.count) {
              <p class="empty">Rien dans cette bibliothèque pour l’instant.</p>
            }
            @if (showsLatest() && library.recent.length) {
              <app-shelf label="Derniers ajouts" [library]="library" [items]="library.recent" />
            }
            @if (showsUnseen() && library.unseen?.length) {
              <app-shelf label="Pas encore vus" [library]="library" [items]="library.unseen!" />
            }
          </section>
        } @empty {
          <p class="empty">Aucune bibliothèque n’est ouverte à ce compte. L’administrateur peut en donner l’accès.</p>
        }
      } @else if (home.error()) {
        <div class="failure" role="alert">
          <h1>{{ message() }}</h1>
          <button type="button" (click)="home.reload()">Réessayer</button>
        </div>
      } @else {
        <p class="empty" role="status">Chargement…</p>
      }
    </main>
  `,
})
export class HomePage {
  private readonly hub = inject(HubState);
  private readonly viewport = inject(ViewportScroller);
  private readonly scroll = toSignal(inject(Router).events.pipe(filter((x) => x instanceof Scroll)));

  protected readonly home = httpResource<HomeAnswer>(() => '/api/home');
  protected readonly message = computed(() => errorMessage(this.home.error()));
  protected readonly showsLatest = computed(() => this.hub.settings()?.home_latest !== 'hide');
  protected readonly showsUnseen = computed(() => this.hub.settings()?.home_unseen !== 'hide');

  /** Attend les réglages du compte : sans eux, un épisode à masquer se verrait un instant. */
  protected readonly resumes = computed(() => {
    const settings = this.hub.settings();

    return settings && this.home.hasValue() ? this.home.value().continue.map((x) => resumeView(x, settings.hide_spoilers)) : [];
  });

  constructor() {
    // Le routeur défile avant l'arrivée des rayons : on refait son défilement une fois la page remplie.
    afterRenderEffect(() => {
      const scroll = this.scroll();

      if (!scroll || !this.home.hasValue()) return;
      if (scroll.position) this.viewport.scrollToPosition(scroll.position);
      else if (scroll.anchor) this.viewport.scrollToAnchor(scroll.anchor);
    });
  }
}
