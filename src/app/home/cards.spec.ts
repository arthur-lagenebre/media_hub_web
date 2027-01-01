import type { ContinueCard } from '../api/types';
import { resumeView, shelfView } from './cards';

const item = { id: '1', type: 'show', title: 'Dark', cover: '/img/item/1' };
const episode = { id: '2', item, image: '/img/entry/2', title: 'Suite', season: 1, number: 2, position: 0, total: 3000, resume: false };
const card = (changes: object = {}) => ({ ...episode, ...changes }) as unknown as ContinueCard;

describe('resumeView', () => {
  it('mène à la fiche de la série, pas de l’épisode', () => {
    expect(resumeView(card()).link).toBe('/titre/1');
  });

  it('montre l’image de l’épisode, puis à défaut celle de la série', () => {
    expect(resumeView(card(), 'show').sources).toEqual(['/img/entry/2', '/img/item/1']);
  });

  it.each(['image', 'image_summary', 'all'] as const)('cache l’image d’un épisode pas commencé (%s)', (hiding) => {
    expect(resumeView(card(), hiding).sources).toEqual(['/img/item/1']);
  });

  it('ne cache le titre d’un épisode qu’avec « all »', () => {
    expect(resumeView(card(), 'image').detail).toBe('Saison 1, épisode 2 : Suite');
    expect(resumeView(card(), 'all').detail).toBe('Saison 1, épisode 2');
  });

  it('ne cache rien d’un épisode commencé', () => {
    const view = resumeView(card({ progress: {}, resume: true, position: 750 }), 'all');

    expect(view).toMatchObject({ detail: 'Saison 1, épisode 2 : Suite', sources: ['/img/entry/2', '/img/item/1'], ratio: 0.25 });
  });
});

describe('resumeView, hors séries', () => {
  const film = { type: 'movie', title: 'Inception', year: '2010', cover: '' };

  it('montre l’année d’un film et le nom du tome d’un livre', () => {
    expect(resumeView(card({ item: film, title: 'Inception' })).detail).toBe('2010');
    expect(resumeView(card({ item: { ...film, type: 'series', title: 'Dumas' }, title: 'Tome 2' })).detail).toBe('Tome 2');
  });
});

describe('shelfView', () => {
  const artist = { id: 'a1', lib: 'musique', type: 'artist', title: 'Daft Punk', n: 4, letter: 'D', added: 0, album: '9' } as const;

  it('montre un artiste par sa photo, puis à défaut par la pochette d’un album', () => {
    expect(shelfView(artist, { id: 'musique', kind: 'music' })).toEqual({
      id: 'a1',
      link: '/artiste/musique/a1',
      title: 'Daft Punk',
      detail: '4 albums',
      sources: ['/img/artist/musique/a1', '/img/item/9'],
    });
  });

  it('dit ce qui est vu, lu ou en cours', () => {
    const mark = (kind: 'movies' | 'shows' | 'books', changes: object) =>
      shelfView({ id: '1', type: 'movie', title: 'T', cover: '', ...changes } as unknown as Parameters<typeof shelfView>[0], {
        id: 'x',
        kind,
      }).mark;

    expect(mark('movies', { n: 1 })).toBe('');
    expect(mark('movies', { n: 1, seen: 0, started: 1 })).toBe('En cours');
    expect(mark('movies', { n: 1, seen: 1, started: 0 })).toBe('Vu');
    expect(mark('shows', { n: 10, seen: 3, started: 1 })).toBe('3 sur 10');
    expect(mark('books', { n: 2, seen: 2 })).toBe('Lu');
  });

  it('ouvre une saga sur ses films', () => {
    const saga = { id: 's1', lib: 'films', type: 'saga', title: 'Alien', n: 4, cover_urls: ['/img/item/1'] } as unknown as Parameters<
      typeof shelfView
    >[0];

    expect(shelfView(saga, { id: 'films', kind: 'movies' })).toMatchObject({
      link: '/bibliotheque/films',
      params: { group: 'Alien' },
      detail: 'Saga, 4 films',
    });
  });
});
