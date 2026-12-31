import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Session } from './session';

/** Présente le jeton de session à l'API, et à elle seule ; un 401 ferme la session et ramène à la connexion. */
export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/') || request.url === '/api/token') return next(request);

  const session = inject(Session);
  const router = inject(Router);
  const token = session.token();

  return next(token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request).pipe(
    catchError((error: unknown) => {
      // Une réponse tardive à un ancien jeton ne ferme pas la session ouverte depuis.
      if (error instanceof HttpErrorResponse && error.status === 401 && token === session.token()) {
        session.close();
        void router.navigate(['/connexion'], { queryParams: router.url === '/' ? {} : { retour: router.url } });
      }

      return throwError(() => error);
    }),
  );
};
