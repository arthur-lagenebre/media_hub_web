import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PlayerBar } from '../music/player-bar';
import { Session } from '../session/session';
import { HubState } from './hub-state';

/** Le cadre des pages d'un compte connecté : la barre du haut et la page. */
@Component({
  selector: 'app-shell',
  imports: [PlayerBar, RouterLink, RouterLinkActive, RouterOutlet],
  styleUrl: './shell.css',
  template: `
    <header>
      <a class="brand" routerLink="/">Médiathèque</a>

      <nav aria-label="Bibliothèques">
        @for (library of hub.libraries(); track library.id) {
          <a
            [routerLink]="['/bibliotheque', library.id]"
            routerLinkActive="here"
            ariaCurrentWhenActive="page"
            [attr.data-kind]="library.kind"
            >{{ library.label }}</a
          >
        }
      </nav>

      <a class="search" routerLink="/recherche" routerLinkActive="here" ariaCurrentWhenActive="page">Rechercher</a>
      <span class="account">{{ hub.value()?.user?.name }}</span>
      <button type="button" (click)="signOut()">Se déconnecter</button>
    </header>

    <router-outlet />
    <app-player-bar />
  `,
})
export class Shell {
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  protected readonly hub = inject(HubState);

  protected signOut(): void {
    this.session.close();
    void this.router.navigate(['/connexion']);
  }
}
