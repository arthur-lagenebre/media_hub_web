import { HttpClient } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import type { TokenAnswer } from '../api/types';

const STORAGE_KEY = 'media-hub.session';

interface Tokens {
  /** Ouvre toute l'API : ne sort jamais de l'en-tête Authorization. */
  session: string;
  /** N'ouvre que les images et les fichiers : le seul jeton permis dans une adresse. */
  media: string;
}

/** La session du compte : deux jetons, gardés dans ce navigateur jusqu'à la déconnexion. */
@Service()
export class Session {
  private readonly http = inject(HttpClient);
  private readonly tokens = signal(restore());

  readonly token = computed(() => this.tokens()?.session ?? null);
  readonly mediaToken = computed(() => this.tokens()?.media ?? null);
  readonly isOpen = computed(() => this.tokens() !== null);

  open(user: string, password: string): Observable<void> {
    return this.http.post<TokenAnswer>('/api/token', { user, password }).pipe(
      tap((answer) => this.keep({ session: answer.token, media: answer.media_token })),
      map(() => undefined),
    );
  }

  /** Garde le jeton que l'API donne à mi-vie de l'ancien ; le jeton de média ne se périme pas. */
  renew(token: string): void {
    const current = this.tokens();

    if (current) this.keep({ ...current, session: token });
  }

  /** L'API ne garde aucune session : se déconnecter, c'est oublier les jetons. */
  close(): void {
    this.tokens.set(null);

    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Stockage refusé par le navigateur : la session n'y était pas.
    }
  }

  private keep(tokens: Tokens): void {
    this.tokens.set(tokens);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
    } catch {
      // Stockage refusé par le navigateur : la session dure jusqu'à la fermeture de l'onglet.
    }
  }
}

function restore(): Tokens | null {
  try {
    const kept = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Tokens> | null;

    return typeof kept?.session === 'string' && typeof kept.media === 'string' ? { session: kept.session, media: kept.media } : null;
  } catch {
    return null;
  }
}
