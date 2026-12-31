import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Session } from './session';

export const signedIn: CanActivateFn = (_, state) =>
  inject(Session).isOpen() || inject(Router).createUrlTree(['/connexion'], { queryParams: state.url === '/' ? {} : { retour: state.url } });

export const signedOut: CanActivateFn = () => !inject(Session).isOpen() || inject(Router).createUrlTree(['/']);
