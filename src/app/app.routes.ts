import { Routes } from '@angular/router';
import type { PlayerPage } from './player/player-page';
import type { ReaderPage } from './reader/reader-page';
import { signedIn, signedOut } from './session/session.guard';

// `/api`, `/img`, `/media` et `/book` vont à l'API : ne jamais donner ces noms à une page.
export const routes: Routes = [
  {
    path: 'connexion',
    title: 'Connexion · Médiathèque',
    canActivate: [signedOut],
    loadComponent: () => import('./session/login-page').then((x) => x.LoginPage),
  },
  {
    path: 'lecture/:id',
    title: 'Médiathèque',
    canActivate: [signedIn],
    canDeactivate: [(page: PlayerPage) => page.leave()],
    loadComponent: () => import('./player/player-page').then((x) => x.PlayerPage),
  },
  {
    path: 'livre/:id',
    title: 'Médiathèque',
    canActivate: [signedIn],
    canDeactivate: [(page: ReaderPage) => page.leave()],
    loadComponent: () => import('./reader/reader-page').then((x) => x.ReaderPage),
  },
  {
    path: '',
    canActivate: [signedIn],
    loadComponent: () => import('./shell/shell').then((x) => x.Shell),
    children: [
      { path: '', pathMatch: 'full', title: 'Médiathèque', loadComponent: () => import('./home/home-page').then((x) => x.HomePage) },
      { path: 'bibliotheque/:id', title: 'Médiathèque', loadComponent: () => import('./library/library-page').then((x) => x.LibraryPage) },
      { path: 'artiste/:library/:id', title: 'Médiathèque', loadComponent: () => import('./music/artist-page').then((x) => x.ArtistPage) },
      {
        path: 'recherche',
        title: 'Recherche · Médiathèque',
        loadComponent: () => import('./search/search-page').then((x) => x.SearchPage),
      },
      { path: 'personne/:name', title: 'Médiathèque', loadComponent: () => import('./search/person-page').then((x) => x.PersonPage) },
      { path: 'titre/:id', title: 'Médiathèque', loadComponent: () => import('./item/item-page').then((x) => x.ItemPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
