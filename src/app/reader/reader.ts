import type { BookView } from '../api/types';

/** Où en est le lecteur : `at` part à l'API, `step` est le cran du curseur, à partir de 1. */
export interface Place {
  at: number;
  step: number;
  label: string;
}

/** Ce que les deux liseuses offrent à la page qui les porte. */
export interface Reading {
  place(): Place;
  /** Tourne une page ; `false` s'il n'y en a plus de ce côté. */
  turn(direction: 1 | -1): boolean;
  /** Comme `turn`, mais finit d'abord de faire défiler une page plus haute que l'écran. */
  advance(direction: 1 | -1): boolean;
  jump(step: number): void;
}

/**
 * Les vues d'un tome : une page, ou deux côte à côte. La couverture reste seule, une page en largeur aussi,
 * et les couples partent du début du tome : on retombe sur les mêmes d'où qu'on vienne.
 */
export function viewsOf(pages: number, double: boolean, wide: ReadonlySet<number>): number[][] {
  const views: number[][] = [];

  for (let page = 0; page < pages; page += views.at(-1)!.length) {
    const paired = double && page > 0 && page + 1 < pages && !wide.has(page) && !wide.has(page + 1);
    views.push(paired ? [page, page + 1] : [page]);
  }

  return views;
}

/** Le nombre qui dit un livre fini : l'API le marque lu à partir de `durée - 1`. */
export function lengthOf(book: BookView): number {
  return book.pages ?? (book.chapters?.length ?? 0) + 1;
}

/** Le titre du sommaire où se trouve un chapitre. */
export function sectionOf(toc: BookView['toc'], chapter: number): string {
  const nearest = Math.max(...(toc ?? []).map((x) => x.chapter).filter((x) => x <= chapter));

  return toc?.find((x) => x.chapter === nearest)?.title ?? '';
}

/** L'API donne le nom du chapitre dans l'archive, pas encore écrit comme une adresse. */
export function chapterPath(name: string): string {
  return name.split('/').map(encodeURIComponent).join('/');
}

/** Où mène un lien du livre ; rien s'il sort de ses chapitres. */
export function targetOf(href: string, path: string, chapters: readonly string[]): { chapter: number; anchor: string } | undefined {
  const url = resolve(href, path);
  const chapter = url ? chapters.findIndex((x) => chapterPath(x) === chapterPath(decode(url.pathname))) : -1;

  return chapter < 0 ? undefined : { chapter, anchor: decode(url!.hash.slice(1)) };
}

/** Un chapitre est du XHTML ; un livre mal écrit se lit quand même, comme du HTML. */
export function parseChapter(text: string): Document {
  const strict = new DOMParser().parseFromString(text, 'application/xhtml+xml');

  return strict.querySelector('parsererror') ? new DOMParser().parseFromString(text, 'text/html') : strict;
}

/**
 * Prépare un chapitre à être montré : rien d'actif n'y reste, et ses images reçoivent leur jeton.
 * Rend les feuilles de style à remplir, chacune à la place de son lien pour garder leur ordre.
 */
export function prepareChapter(chapter: Document, path: string, urlOf: (path: string) => string): { path: string; style: Element }[] {
  const sheets: { path: string; style: Element }[] = [];

  for (const style of chapter.querySelectorAll('style')) style.textContent = withTokens(style.textContent, path, urlOf);
  for (const link of chapter.querySelectorAll('link[rel~="stylesheet"][href]')) {
    const file = fileOf(link.getAttribute('href')!, path);

    if (!file) continue;

    const style = chapter.createElementNS('http://www.w3.org/1999/xhtml', 'style');
    link.replaceWith(style);
    sheets.push({ path: file, style });
  }
  for (const element of chapter.querySelectorAll('script, link, meta, base, iframe, object, embed')) element.remove();
  for (const element of chapter.querySelectorAll('img, image, source, audio, video')) {
    element.removeAttribute('srcset');
    for (const name of ['src', 'href', 'xlink:href', 'poster']) {
      const file = fileOf(element.getAttribute(name) ?? '', path);
      if (file) element.setAttribute(name, urlOf(file));
    }
  }

  return sheets;
}

/** Les polices et les images d'une feuille de style, avec leur jeton. */
export function withTokens(css: string, path: string, urlOf: (path: string) => string): string {
  return css.replace(/url\(\s*(["']?)(.*?)\1\s*\)/g, (all, _quote, target: string) => {
    const file = fileOf(target, path);

    return file ? `url("${urlOf(file)}")` : all;
  });
}

function fileOf(target: string, path: string): string | undefined {
  const url = target ? resolve(target, path) : undefined;

  return url?.pathname.startsWith('/book/') ? url.pathname : undefined;
}

/** Une adresse écrite dans le fichier `path` du livre ; rien si elle mène ailleurs que sur le serveur. */
function resolve(target: string, path: string): URL | undefined {
  try {
    const url = new URL(target, `http://hub.invalid${path}`);

    return url.host === 'hub.invalid' ? url : undefined;
  } catch {
    return undefined;
  }
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
