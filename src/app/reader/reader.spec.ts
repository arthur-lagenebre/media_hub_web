import { parseChapter, prepareChapter, sectionOf, targetOf, viewsOf, withTokens } from './reader';

const path = '/book/b1/epub/OPS/texte/c1.xhtml';
const urlOf = (x: string) => `${x}?token=m1`;

describe('viewsOf', () => {
  it('montre une page à la fois, ou deux après la couverture', () => {
    expect(viewsOf(4, false, new Set())).toEqual([[0], [1], [2], [3]]);
    expect(viewsOf(6, true, new Set())).toEqual([[0], [1, 2], [3, 4], [5]]);
  });

  it('laisse seule une page en largeur, et reprend les couples après elle', () => {
    expect(viewsOf(7, true, new Set([2]))).toEqual([[0], [1], [2], [3, 4], [5, 6]]);
  });
});

describe('prepareChapter', () => {
  it('retire ce qui est actif et donne leur jeton aux fichiers du livre seulement', () => {
    const chapter = parseChapter(`<html xmlns="http://www.w3.org/1999/xhtml"><head>
      <base href="http://ailleurs.test/"/><link rel="stylesheet" href="../s.css"/><script src="x.js"/></head>
      <body><img src="../images/a%20b.png"/><img src="http://ailleurs.test/p.png"/><iframe src="c2.xhtml"/></body></html>`);

    const sheets = prepareChapter(chapter, path, urlOf);

    expect(sheets.map((x) => x.path)).toEqual(['/book/b1/epub/OPS/s.css']);
    expect(sheets[0].style.parentElement?.localName).toBe('head');
    expect(chapter.querySelector('base, link, script, iframe')).toBeNull();
    expect([...chapter.querySelectorAll('img')].map((x) => x.getAttribute('src'))).toEqual([
      '/book/b1/epub/OPS/images/a%20b.png?token=m1',
      'http://ailleurs.test/p.png',
    ]);
  });

  it('lit quand même un chapitre mal écrit', () => {
    expect(parseChapter('<html><body><p>Un<br>deux</body></html>').body.textContent).toBe('Undeux');
  });

  it('donne leur jeton aux polices d’une feuille de style, pas aux images qu’elle contient', () => {
    expect(withTokens(`a{src:url('f.otf')} b{background:url(data:image/png;base64,AA)}`, '/book/b1/epub/s.css', urlOf)).toBe(
      'a{src:url("/book/b1/epub/f.otf?token=m1")} b{background:url(data:image/png;base64,AA)}',
    );
  });
});

describe('targetOf', () => {
  const chapters = ['/book/b1/epub/OPS/texte/c1.xhtml', '/book/b1/epub/OPS/texte/c é 2.xhtml'];

  it('suit un lien vers un chapitre ou une note, pas hors du livre', () => {
    expect(targetOf('c%20%C3%A9%202.xhtml#n1', path, chapters)).toEqual({ chapter: 1, anchor: 'n1' });
    expect(targetOf('#n2', path, chapters)).toEqual({ chapter: 0, anchor: 'n2' });
    expect(targetOf('https://ailleurs.test/', path, chapters)).toBeUndefined();
  });
});

describe('sectionOf', () => {
  it('donne l’entrée du sommaire où l’on est', () => {
    const entry = (title: string, chapter: number) => ({ title, chapter, anchor: '', level: 0 });
    const toc = [entry('Un', 1), entry('Un, suite', 1), entry('Deux', 4)];

    expect([0, 1, 3, 4].map((x) => sectionOf(toc, x))).toEqual(['', 'Un', 'Un', 'Deux']);
    expect(sectionOf(undefined, 2)).toBe('');
  });
});
