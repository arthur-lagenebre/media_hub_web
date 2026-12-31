import { HttpErrorResponse } from '@angular/common/http';
import type { ErrorView } from './types';

/** Le message à montrer : celui de l'API quand elle en donne un, sinon ce qui s'est passé. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return 'Une erreur inattendue est survenue.';

  const message = (error.error as Partial<ErrorView> | null)?.error;

  if (typeof message === 'string' && message) return message;

  return error.status === 0 || error.status >= 500 ? 'Le serveur ne répond pas.' : `Le serveur a refusé la demande (${error.status}).`;
}
