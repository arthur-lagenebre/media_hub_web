import { Component, inject, input, signal } from '@angular/core';
import { FormField, form, required, submit } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../api/api-error';
import { Session } from './session';

@Component({
  selector: 'app-login-page',
  imports: [FormField],
  styleUrl: './login-page.css',
  template: `
    <main>
      <form (submit)="signIn($event)">
        <h1>Médiathèque</h1>

        <label for="user">Nom</label>
        <input id="user" autocomplete="username" autocapitalize="none" spellcheck="false" [formField]="credentials.user" />

        <label for="password">Mot de passe</label>
        <input id="password" type="password" autocomplete="current-password" [formField]="credentials.password" />

        <p role="alert">{{ problem() }}</p>

        <button type="submit" [disabled]="credentials().submitting()">
          {{ credentials().submitting() ? 'Connexion…' : 'Se connecter' }}
        </button>
      </form>
    </main>
  `,
})
export class LoginPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  /** La page demandée avant la connexion, prise dans l'adresse (`?retour=`). */
  readonly retour = input<string>();

  protected readonly problem = signal('');
  protected readonly credentials = form(signal({ user: '', password: '' }), (path) => {
    required(path.password);
  });

  protected async signIn(event: Event): Promise<void> {
    event.preventDefault();

    if (this.credentials().invalid()) {
      this.problem.set('Entre ton mot de passe.');

      return;
    }

    this.problem.set('');
    await submit(this.credentials, async () => {
      const { user, password } = this.credentials().value();

      try {
        await firstValueFrom(this.session.open(user.trim(), password));
        await this.router.navigateByUrl(this.retour() ?? '/', { replaceUrl: true });
      } catch (error) {
        this.problem.set(errorMessage(error));
      }
    });
  }
}
