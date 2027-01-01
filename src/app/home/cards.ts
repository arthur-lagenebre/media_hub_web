import type { ContinueCard, HomeShelf, LibraryPage, StateView } from '../api/types';

type Hiding = StateView['settings']['hide_spoilers'];

export interface ResumeView {
  id: string;
  link: string;
  title: string;
  detail: string;
  sources: (string | undefined)[];
  /** La part déjà lue, de 0 à 1. */
  ratio: number;
}

/** Ce que montre une carte de « Reprendre ». L'épisode suivant d'une série, pas encore commencé, suit le réglage « Masquer les épisodes non vus ». */
export function resumeView(card: ContinueCard, hiding: Hiding = 'show'): ResumeView {
  const unseen = card.item.type === 'show' && !card.progress;
  const hidesImage = unseen && hiding !== 'show';

  return {
    id: card.id,
    link: `/titre/${card.item.id}`,
    title: card.item.title,
    detail:
      card.item.type === 'show'
        ? episodeName(card, unseen && hiding === 'all')
        : card.title === card.item.title
          ? card.item.year
          : card.title,
    sources: hidesImage ? [card.item.cover] : [card.image, card.item.cover],
    ratio: card.resume && card.total > 0 ? Math.min(1, card.position / card.total) : 0,
  };
}

function episodeName(card: ContinueCard, hidesTitle: boolean): string {
  const number = card.number === null ? '' : `épisode ${card.number}`;
  const place = !card.season ? number : [`saison ${card.season}`, number].filter(Boolean).join(', ');
  const name = [place, hidesTitle ? '' : card.title].filter(Boolean).join(' : ');

  return name.charAt(0).toLocaleUpperCase('fr') + name.slice(1);
}

export interface ShelfView {
  id: string;
  link: string;
  /** Un artiste ou une saga ouvrent leur bibliothèque, réduite à leurs titres. */
  params?: { group: string };
  title: string;
  detail: string;
  sources: string[];
}

/** Ce que montre une étiquette de rayon. La musique arrive par albums ou par artistes, selon le réglage du compte. */
export function shelfView(card: LibraryPage['items'][number], library: Pick<HomeShelf, 'id' | 'kind'>): ShelfView {
  if (card.type === 'artist') {
    return {
      id: card.id,
      link: `/bibliotheque/${card.lib}`,
      params: { group: card.title },
      title: card.title,
      detail: card.n > 1 ? `${card.n} albums` : '1 album',
      sources: [`/img/artist/${card.lib}/${card.id}`, `/img/item/${card.album}`],
    };
  }

  if (card.type === 'saga') {
    return {
      id: card.id,
      link: `/bibliotheque/${card.lib}`,
      params: { group: card.title },
      title: card.title,
      detail: `Saga, ${card.n} films`,
      sources: card.cover_urls,
    };
  }

  const grouped = library.kind === 'music' || library.kind === 'books';

  return { id: card.id, link: `/titre/${card.id}`, title: card.title, detail: (grouped && card.grp) || card.year, sources: [card.cover] };
}
