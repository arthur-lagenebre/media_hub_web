import type { ArtistPage } from '../api/types';
import { artistFacts, membersOf } from './artist';

const artist = (changes: object = {}) =>
  ({ albums: [{}], collaborations: [{}], genres: ['Electro'], duration: 3600, ...changes }) as unknown as ArtistPage;
const member = (name: string, former: boolean, roles: string[] = []) => ({ name, former, roles, period: '' });

it('résume un artiste avec ou sans fiche MusicBrainz', () => {
  expect(artistFacts(artist())).toEqual(['2 albums', '1 h 00', 'Electro']);
  expect(artistFacts(artist({ info: { facts: 'Groupe · France' } }))[0]).toBe('Groupe · France');
});

it('sépare les membres actuels des anciens', () => {
  const info = { members: [member('Ana', false, ['chant', 'basse']), member('Bob', true)] };

  expect(membersOf(artist({ info }))).toEqual([
    { label: 'Membres', text: 'Ana (chant, basse)' },
    { label: 'Anciens', text: 'Bob' },
  ]);
  expect(membersOf(artist())).toEqual([]);
});
