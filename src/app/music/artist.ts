import type { ArtistPage } from '../api/types';
import { Credits, counted, runtime } from '../item/item';

/** La ligne sous le nom : qui il est, ce que la médiathèque en a, ses genres. */
export function artistFacts(artist: ArtistPage): string[] {
  const albums = artist.albums.length + artist.collaborations.length;

  return [
    artist.info?.facts,
    counted(albums, 'album'),
    artist.duration >= 60 ? runtime(artist.duration) : '',
    artist.genres.join(', '),
  ].filter((x): x is string => !!x);
}

/** Les membres d'un groupe, ceux d'aujourd'hui puis les anciens. */
export function membersOf(artist: ArtistPage): Credits[] {
  const members = artist.info?.members ?? [];
  const names = (former: boolean) =>
    members
      .filter((x) => x.former === former)
      .map((x) => (x.roles.length ? `${x.name} (${x.roles.join(', ')})` : x.name))
      .join(', ');

  return [
    { label: 'Membres', text: names(false) },
    { label: 'Anciens', text: names(true) },
  ].filter((x) => x.text);
}
