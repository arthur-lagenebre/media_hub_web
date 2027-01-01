import type { LibraryPage, StateView } from '../api/types';
import { countOf, libraryQuery, sortsOf, statesOf } from './library';

const settings = (changes: object = {}) => ({ movie_view: 'sagas', music_view: 'albums', ...changes }) as StateView['settings'];

describe('libraryQuery', () => {
  it('n’envoie que les filtres choisis, à la bonne page', () => {
    expect(libraryQuery('shows', settings(), { page: 3, q: '', genre: 'Drame', sort: undefined })).toEqual({
      genre: 'Drame',
      offset: 240,
      limit: 120,
    });
  });

  it('suit les vues choisies par le compte', () => {
    expect(libraryQuery('movies', settings(), { page: 1 })).toMatchObject({ sagas: '1' });
    expect(libraryQuery('movies', settings({ movie_view: 'films' }), { page: 1 })).not.toHaveProperty('sagas');
    expect(libraryQuery('music', settings({ music_view: 'artists' }), { page: 1 })).toMatchObject({ view: 'artists' });
  });

  it('montre les titres d’une saga ou d’un artiste, pas leur vignette', () => {
    const artists = settings({ music_view: 'artists' });

    expect(libraryQuery('movies', settings(), { page: 1, group: 'Alien' })).toEqual({
      group: 'Alien',
      sort: 'part',
      offset: 0,
      limit: 120,
    });
    expect(libraryQuery('music', artists, { page: 1, group: 'Daft Punk' })).toEqual({ q: 'Daft Punk', offset: 0, limit: 120 });
  });
});

describe('countOf', () => {
  const page = (kind: string, changes: object) => ({ library: { kind }, total: 2, ...changes }) as LibraryPage;

  it('compte selon la bibliothèque', () => {
    expect(countOf(page('movies', { sagas: 1, films: 5 }))).toBe('5 films · 1 saga');
    expect(countOf(page('movies', {}))).toBe('2 films');
    expect(countOf(page('music', { artists: 1, albums: 3, eps: 2, singles: 0 }))).toBe('1 artiste · 3 albums · 2 EP');
    expect(countOf(page('books', { total: 0 }))).toBe('');
  });
});

it('ne propose ni tri ni statut en musique, où l’API les refuse', () => {
  expect([sortsOf('music'), statesOf('music')]).toEqual([[], []]);
});
