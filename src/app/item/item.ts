import type { EntryCard, ItemPage, StateView } from '../api/types';
import type { Track } from '../music/audio-player';

type Hiding = StateView['settings']['hide_spoilers'];

/** « 2 h 05 », ou « 48 min » sous une heure. */
export function runtime(seconds: number): string {
  const minutes = Math.round(seconds / 60);

  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

/** « 3:32 », ou « 1:02:03 » à partir d'une heure. */
export function clock(seconds: number): string {
  const whole = Math.round(seconds);
  const two = (x: number) => String(x).padStart(2, '0');
  const minutes = Math.floor(whole / 60);

  return minutes < 60 ? `${minutes}:${two(whole % 60)}` : `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(whole % 60)}`;
}

export function counted(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count > 1 ? many : one}`;
}

/** La ligne sous le titre : l'année, la taille, les genres et la note. */
export function factsOf(item: ItemPage): string[] {
  const length = item.entries.reduce((sum, x) => sum + x.duration, 0);
  const sizes = {
    movie: () => [],
    show: () => [item.seasons?.length ? counted(item.seasons.length, 'saison') : '', counted(item.entries.length, 'épisode')],
    album: () => [counted(item.entries.length, 'titre')],
    series: () => [counted(item.entries.length, item.unit ?? 'volume', item.units)],
  }[item.type]();
  const timed = item.type === 'movie' || item.type === 'album';
  const rating = item.tmdb_rating ? `${item.tmdb_rating.toLocaleString('fr')}/10 sur TMDB` : '';

  return [item.year, ...sizes, timed && length >= 60 ? runtime(length) : '', item.genres.join(', '), rating].filter(Boolean);
}

export interface Credits {
  label: string;
  text: string;
  /** Ceux qui ont une page, à la place du texte. */
  people?: { name: string; role?: string }[];
}

/** Ceux qui ont fait le titre, et ce qui manque à une série de livres. */
export function creditsOf(item: ItemPage): Credits[] {
  const missing = item.missing?.map((x) => [item.missing!.length > 1 ? x.label : '', x.numbers.join(', ')].filter(Boolean).join(' '));

  return [
    { label: 'Réalisation', text: '', people: item.directors?.map((name) => ({ name })) },
    // L'API ne fait pas de page à un scénariste.
    { label: 'Scénario', text: item.writers?.join(', ') },
    { label: 'Avec', text: '', people: item.actors },
    { label: 'Auteurs', text: item.authors?.join(', ') },
    { label: 'Éditeur', text: item.publisher },
    // Pour un livre, `label` répète le rayon.
    { label: 'Label', text: item.type === 'album' ? item.label : '' },
    { label: 'Manquants', text: missing?.join(' ; ') },
  ].filter((x): x is Credits => !!x.text || !!x.people?.length);
}

/** Les artistes d'un album ; `id` mène à leur page quand l'API le donne. */
export function artistsOf(item: ItemPage): { name: string; id?: string | null }[] {
  const artists = item.credits ?? [{ name: item.artist ?? null, id: item.artist_id ?? null }];

  return item.type === 'album' ? artists.flatMap(({ name, id }) => (name ? [{ name, id }] : [])) : [];
}

/** Les pistes d'un album, telles que le lecteur de musique les attend. */
export function tracksOf(item: ItemPage): Track[] {
  if (item.type !== 'album') return [];

  return item.entries.map((x) => ({
    id: x.id,
    title: x.title,
    artist: x.artist || item.artist || '',
    album: item.title,
    item: item.id,
    cover: item.cover,
  }));
}

export interface EntryView {
  id: string;
  /** La page qui lit ce fichier ; vide s'il ne s'y lit pas. */
  link: string;
  title: string;
  detail: string;
  summary: string;
  /** Vide pour une piste, qui n'a pas d'image à elle. */
  sources: (string | undefined)[];
  done: boolean;
  /** La part déjà lue, de 0 à 1 ; 0 une fois le fichier fini. */
  ratio: number;
}

/** Ce que montre la ligne d'un fichier. Un épisode pas commencé suit le réglage « Masquer les épisodes non vus ». */
export function entryView(entry: EntryCard, item: ItemPage, hiding: Hiding): EntryView {
  const { progress } = entry;
  const hides = item.type === 'show' && !progress ? hiding : 'show';

  return {
    id: entry.id,
    link: linkOf(entry),
    title: entryTitle(entry, item, hides === 'all'),
    detail: entryDetail(entry, item),
    summary: hides === 'image_summary' || hides === 'all' ? '' : entry.summary,
    sources: entry.kind === 'audio' ? [] : [hides === 'show' ? entry.image : '', item.cover],
    done: !!progress?.done,
    ratio: progress && !progress.done && progress.duration > 0 ? Math.min(1, progress.position / progress.duration) : 0,
  };
}

/** Une piste se lit sans changer de page ; un livre, seulement dans les formats que l'API sait ouvrir. */
function linkOf(entry: EntryCard): string {
  if (entry.kind === 'video') return `/lecture/${entry.id}`;

  return entry.kind === 'book' && ['cbz', 'epub'].includes(entry.format) ? `/livre/${entry.id}` : '';
}

function entryTitle(entry: EntryCard, item: ItemPage, hidden: boolean): string {
  if (item.type === 'show' && (hidden || !entry.title)) return entry.number === null ? 'Épisode' : `Épisode ${entry.number}`;

  const numbered = item.type === 'show' || item.type === 'album';

  return numbered && entry.number !== null ? `${entry.number}. ${entry.title}` : entry.title;
}

function entryDetail(entry: EntryCard, item: ItemPage): string {
  if (entry.kind === 'book') return entry.pages ? counted(entry.pages, 'page') : '';
  if (entry.kind === 'video') return entry.duration ? runtime(entry.duration) : '';

  const guest = entry.artist === item.artist ? '' : entry.artist;

  return [guest, entry.duration ? clock(entry.duration) : ''].filter(Boolean).join(' · ');
}

/** Le bouton de lecture d'une vidéo ou d'un livre : le fichier que l'API propose, et ce que fera le bouton. */
export function playOf(item: ItemPage): { link: string; label: string } | undefined {
  const entry = item.entries.find((x) => x.id === item.resume);

  const link = entry && linkOf(entry);

  if (!link) return undefined;

  const verb = entry.progress && !entry.progress.done ? 'Reprendre' : 'Lire';
  const place = [entry.season ? `saison ${entry.season}` : '', entry.number === null ? '' : `épisode ${entry.number}`]
    .filter(Boolean)
    .join(', ');

  const name = item.type === 'show' ? place : item.type === 'series' && item.entries.length > 1 ? entry.title : '';

  return { link, label: name ? `${verb} : ${name}` : verb };
}

export interface EntryGroup {
  title: string;
  /** Une série n'ouvre que la saison où reprendre. */
  open: boolean;
  done: boolean;
  /** Une saison parmi d'autres se marque vue à part ; l'API la désigne par ce numéro. */
  season?: number;
  entries: EntryView[];
}

/** Les fichiers rangés par saison ou par disque. Un film d'un seul fichier n'a pas de liste. */
export function groupsOf(item: ItemPage, hiding: Hiding): EntryGroup[] {
  if (item.type === 'movie' && item.entries.length < 2) return [];

  const groups = new Map<string, EntryCard[]>();

  for (const entry of item.entries) {
    const title = groupTitle(entry, item);
    groups.set(title, [...(groups.get(title) ?? []), entry]);
  }

  return [...groups].map(([title, entries]) => ({
    title,
    done: isDone(entries),
    season: item.type === 'show' && groups.size > 1 ? (entries[0].season ?? undefined) : undefined,
    open: item.type !== 'show' || groups.size === 1 || entries.some((x) => x.id === item.resume),
    entries: entries.map((x) => entryView(x, item, hiding)),
  }));
}

export function isDone(entries: readonly EntryCard[]): boolean {
  return entries.length > 0 && entries.every((x) => x.progress?.done);
}

function groupTitle(entry: EntryCard, item: ItemPage): string {
  if (item.type === 'movie') return 'Parties';
  if (item.type === 'show') return entry.season === 0 ? 'Spéciaux' : `Saison ${entry.season ?? 1}`;
  if (item.type === 'series') {
    const units = item.units || 'volumes';

    return units.charAt(0).toLocaleUpperCase('fr') + units.slice(1);
  }
  if ((item.discs ?? 1) < 2) return 'Titres';

  const disc = entry.disc ?? 1;

  return [`Disque ${disc}`, item.disc_titles?.[disc]].filter(Boolean).join(' · ');
}
