import type { LibraryPage, LibraryView, StateView } from '../api/types';
import { counted } from '../item/item';

export const PAGE_SIZE = 120;

type Kind = LibraryView['kind'];

/** Ce que dit l'adresse de la page, sous les noms de l'API. */
export interface Filters {
  q?: string;
  genre?: string;
  section?: string;
  sort?: string;
  filter?: string;
  /** Une saga de films ou un artiste : la page ne montre que ses titres. */
  group?: string;
  page: number;
}

/** Les paramètres de la grille. Le compte choisit de voir les films par sagas et la musique par artistes. */
export function libraryQuery(kind: Kind | undefined, settings: StateView['settings'], filters: Filters): Record<string, string | number> {
  const { page, group, ...chosen } = filters;
  const range = { offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE };

  // shortcut: un artiste se retrouve par son nom, donc un homonyme ou un titre qui le cite aussi ; à remplacer par la page d'un artiste.
  if (group) return { ...(kind === 'music' ? { q: group } : { group, sort: 'part' }), ...range };

  return {
    ...Object.fromEntries(Object.entries(chosen).filter((x): x is [string, string] => !!x[1])),
    ...(kind === 'movies' && settings.movie_view === 'sagas' ? { sagas: '1' } : {}),
    ...(kind === 'music' && settings.music_view === 'artists' ? { view: 'artists' } : {}),
    ...range,
  };
}

/** Ce que les filtres laissent, en toutes lettres. */
export function countOf(page: LibraryPage): string {
  if (!page.total) return '';

  const counts = {
    movies: () => (page.sagas ? [counted(page.films ?? 0, 'film'), counted(page.sagas, 'saga')] : [counted(page.total, 'film')]),
    shows: () => [counted(page.total, 'série')],
    books: () => [counted(page.total, 'série')],
    music: () => [
      counted(page.artists ?? 0, 'artiste'),
      counted(page.albums ?? 0, 'album'),
      page.eps ? `${page.eps} EP` : '',
      page.singles ? counted(page.singles, 'single') : '',
    ],
  }[page.library.kind]();

  return counts.filter(Boolean).join(' · ');
}

/** Les tris proposés ; l'API n'en a pas pour la musique. */
export function sortsOf(kind: Kind): [string, string][] {
  if (kind === 'music') return [];

  const dates: [string, string][] = [
    ['added', 'Ajouts récents'],
    ['year', 'Plus récents'],
    ['year-asc', 'Plus anciens'],
  ];

  return kind === 'books'
    ? [['', 'Collection'], ...dates]
    : [['', 'Titre'], ...dates, ['rating', 'Mieux notés'], ['my-rating', 'Mon avis']];
}

/** Où en est le compte ; l'API n'a pas ce filtre pour la musique. */
export function statesOf(kind: Kind): [string, string][] {
  if (kind === 'music') return [];

  return [
    ['', 'Tout'],
    ['todo', kind === 'books' ? 'À lire' : 'À voir'],
    ['progress', 'En cours'],
    ['done', 'Fini'],
  ];
}
