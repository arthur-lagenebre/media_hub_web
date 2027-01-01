import type { EntryCard, ItemPage } from '../api/types';
import { artistsOf, clock, creditsOf, entryView, factsOf, groupsOf, playOf, runtime } from './item';

const episode = {
  id: 'e2',
  kind: 'video',
  title: 'Suite',
  summary: 'Après.',
  season: 1,
  number: 2,
  duration: 3000,
  image: '/img/entry/e2',
};
const entry = (changes: object = {}) => ({ ...episode, ...changes }) as EntryCard;
const show = (changes: object = {}) =>
  ({
    id: '1',
    type: 'show',
    title: 'Dark',
    year: '2017',
    genres: [],
    cover: '/img/item/1',
    resume: null,
    entries: [],
    ...changes,
  }) as unknown as ItemPage;

describe('entryView', () => {
  const view = (hiding: Parameters<typeof entryView>[2], changes: object = {}) => entryView(entry(changes), show(), hiding);

  it('montre tout d’un épisode quand rien n’est à masquer', () => {
    expect(view('show')).toMatchObject({
      title: '2. Suite',
      summary: 'Après.',
      detail: '50 min',
      sources: ['/img/entry/e2', '/img/item/1'],
    });
  });

  it('masque d’un épisode pas commencé ce que dit le réglage', () => {
    expect(view('image')).toMatchObject({ title: '2. Suite', summary: 'Après.', sources: ['', '/img/item/1'] });
    expect(view('image_summary')).toMatchObject({ title: '2. Suite', summary: '', sources: ['', '/img/item/1'] });
    expect(view('all')).toMatchObject({ title: 'Épisode 2', summary: '', sources: ['', '/img/item/1'] });
  });

  it('ne masque rien d’un épisode commencé, et dit où il en est', () => {
    const progress = { position: 750, duration: 3000, done: false, updated: 0 };

    expect(view('all', { progress })).toMatchObject({ title: '2. Suite', summary: 'Après.', ratio: 0.25, done: false });
    expect(view('all', { progress: { ...progress, done: true } })).toMatchObject({ ratio: 0, done: true });
  });

  it('ne masque ni un livre ni une piste', () => {
    const book = entry({ kind: 'book', title: 'Tome 01', number: 1, pages: 200 });
    const track = entry({ kind: 'audio', title: 'Aerodynamic', artist: 'Daft Punk', duration: 212 });

    expect(entryView(book, show({ type: 'series' }), 'all')).toMatchObject({ title: 'Tome 01', summary: 'Après.', detail: '200 pages' });
    expect(entryView(track, show({ type: 'album', artist: 'Daft Punk' }), 'all')).toMatchObject({
      title: '2. Aerodynamic',
      detail: '3:32',
      sources: [],
    });
  });
});

describe('groupsOf', () => {
  it('range une série par saison et n’ouvre que celle où reprendre', () => {
    const entries = [entry({ id: 'a', season: 0 }), entry({ id: 'b' }), entry({ id: 'c', season: 2 })];

    expect(groupsOf(show({ entries, resume: 'c' }), 'show').map((x) => [x.title, x.open])).toEqual([
      ['Spéciaux', false],
      ['Saison 1', false],
      ['Saison 2', true],
    ]);
  });

  it('dit quelle saison marquer vue, et si elle l’est déjà', () => {
    const progress = { position: 3000, duration: 3000, done: true, updated: 0 };
    const seasons = [entry({ id: 'a', progress }), entry({ id: 'b', season: 2, progress }), entry({ id: 'c', season: 2 })];

    expect(groupsOf(show({ entries: seasons }), 'show').map((x) => [x.season, x.done])).toEqual([
      [1, true],
      [2, false],
    ]);
    // Une seule saison : le bouton de la fiche suffit.
    expect(groupsOf(show({ entries: [seasons[0]] }), 'show')[0].season).toBeUndefined();
  });

  it('range un album par disque, tous ouverts', () => {
    const entries = [entry({ id: 'a', disc: 1 }), entry({ id: 'b', disc: 2 })];
    const groups = groupsOf(show({ type: 'album', entries, discs: 2, disc_titles: { 2: 'Bonus' } }), 'show');

    expect(groups.map((x) => [x.title, x.open])).toEqual([
      ['Disque 1', true],
      ['Disque 2 · Bonus', true],
    ]);
  });

  it('ne liste pas le fichier unique d’un film', () => {
    expect(groupsOf(show({ type: 'movie', entries: [entry()] }), 'show')).toEqual([]);
  });
});

describe('playOf', () => {
  it('propose l’épisode que donne l’API, à lire ou à reprendre', () => {
    const progress = { position: 750, duration: 3000, done: false, updated: 0 };

    expect(playOf(show({ resume: 'e2', entries: [entry()] }))).toEqual({ link: '/lecture/e2', label: 'Lire : saison 1, épisode 2' });
    expect(playOf(show({ resume: 'e2', entries: [entry({ progress })] }))?.label).toBe('Reprendre : saison 1, épisode 2');
    expect(playOf(show({ type: 'movie', resume: 'e2', entries: [entry()] }))?.label).toBe('Lire');
  });

  it('propose le tome à lire, sauf dans un format que l’API n’ouvre pas', () => {
    const books = (format: string, ...others: EntryCard[]) =>
      playOf(show({ type: 'series', resume: 'e2', entries: [entry({ kind: 'book', title: 'Tome 02', format }), ...others] }));

    expect(books('cbz', entry({ id: 'e3' }))).toEqual({ link: '/livre/e2', label: 'Lire : Tome 02' });
    expect(books('epub')?.label).toBe('Lire');
    expect(books('cbr')).toBeUndefined();
  });
});

describe('artistsOf', () => {
  it('donne l’artiste d’un album, ou chacun de ceux d’une collaboration', () => {
    const album = { type: 'album', artist: 'A & B', artist_id: 'a' };

    expect(artistsOf(show(album))).toEqual([{ name: 'A & B', id: 'a' }]);
    expect(
      artistsOf(
        show({
          ...album,
          credits: [
            { name: 'A', id: 'a' },
            { name: 'B', id: 'b' },
          ],
        }),
      ).map((x) => x.name),
    ).toEqual(['A', 'B']);
    expect(artistsOf(show())).toEqual([]);
  });
});

describe('les lignes de la fiche', () => {
  it('résume un film, une série et des livres', () => {
    const movie = show({ type: 'movie', entries: [entry({ duration: 8880 })], genres: ['Action'], tmdb_rating: 7.8 });

    expect(factsOf(movie)).toEqual(['2017', '2 h 28', 'Action', '7,8/10 sur TMDB']);
    expect(factsOf(show({ seasons: [1, 2], entries: [entry(), entry(), entry()] }))).toEqual(['2017', '2 saisons', '3 épisodes']);
    expect(factsOf(show({ type: 'series', year: '', unit: 'tome', units: 'tomes', entries: [entry()] }))).toEqual(['1 tome']);
  });

  it('passe à l’heure suivante sans écrire 60 minutes', () => {
    expect([runtime(3590), runtime(7170)]).toEqual(['1 h 00', '2 h 00']);
  });

  it('écrit les heures d’une durée seulement quand il y en a', () => {
    expect([clock(65), clock(3723)]).toEqual(['1:05', '1:02:03']);
  });

  it('ne garde que les crédits connus, et dit les tomes manquants', () => {
    const books = show({
      type: 'series',
      label: 'Manga',
      authors: ['Kishimoto'],
      missing: [{ label: 'Naruto', numbers: [3, 5], total: 6 }],
    });

    expect(creditsOf(books)).toEqual([
      { label: 'Auteurs', text: 'Kishimoto' },
      { label: 'Manquants', text: '3, 5' },
    ]);
  });

  it('donne un lien aux réalisateurs et aux acteurs, pas aux scénaristes', () => {
    const actors = [{ name: 'Sigourney Weaver', role: 'Ripley' }];

    expect(creditsOf(show({ directors: ['Ridley Scott'], writers: ['Dan O’Bannon'], actors }))).toEqual([
      { label: 'Réalisation', text: '', people: [{ name: 'Ridley Scott' }] },
      { label: 'Scénario', text: 'Dan O’Bannon' },
      { label: 'Avec', text: '', people: actors },
    ]);
    expect(creditsOf(show({ directors: [], actors: [] }))).toEqual([]);
  });
});
