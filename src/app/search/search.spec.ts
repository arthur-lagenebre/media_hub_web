import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { PersonPage } from '../api/types';
import { datesOf, personFacts } from './person';
import { SearchPage } from './search-page';

describe('SearchPage', () => {
  let page: ComponentFixture<SearchPage>;
  let server: HttpTestingController;
  const text = () => (page.nativeElement as HTMLElement).textContent;
  const search = async (q: string, answer?: object) => {
    page.componentRef.setInput('q', q);
    page.detectChanges();
    if (answer) server.expectOne((x) => x.url === '/api/search' && x.params.get('q') === q.trim()).flush(answer);
    await page.whenStable();
  };
  const card = (id: string) => ({ id, type: 'movie', title: `Film ${id}`, year: '1979', cover: '' });
  const films = (...items: object[]) => ({ id: 'films', label: 'Films', kind: 'movies', items });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    server = TestBed.inject(HttpTestingController);
    page = TestBed.createComponent(SearchPage);
  });

  it('attend deux lettres, puis montre titres et personnes', async () => {
    await search('a ');
    server.expectNone(() => true);
    expect(text()).toContain('Tapez au moins deux lettres.');

    await search('alien ', { results: [films(card('1'))], people: [{ name: 'Ridley Scott', titles: 2 }] });
    expect(text()).toContain('Film 1');
    expect((page.nativeElement as HTMLElement).querySelector('.people a')?.getAttribute('href')).toBe('/personne/Ridley%20Scott');
    expect(text()).not.toContain('Tout voir');
  });

  it('mène à la bibliothèque quand l’API a coupé la liste', async () => {
    await search('le', { results: [films(...Array.from({ length: 40 }, (_, x) => card(`${x}`)))], people: [] });
    expect((page.nativeElement as HTMLElement).querySelector('.more')?.getAttribute('href')).toBe('/bibliotheque/films?q=le');
  });

  it('dit quand rien ne correspond, et oublie les résultats d’un texte effacé', async () => {
    await search('zzz', { results: [], people: [] });
    expect(text()).toContain('Rien ne correspond à « zzz ».');

    await search('alien', { results: [films(card('1'))], people: [] });
    await search('');
    expect(text()).not.toContain('Film 1');
  });
});

it('résume une personne, avec ou sans fiche', () => {
  const person = { roles: { director: 1, actor: 6 } } as PersonPage;
  const info = { birthday: '1974-04-28', deathday: '', place_of_birth: 'Madrid, Espagne' };

  expect(personFacts(person)).toEqual(['À la réalisation de 1 titre', 'Au casting de 6 titres']);
  expect(datesOf(person)).toEqual([]);
  expect(datesOf({ ...person, info } as PersonPage)).toEqual([{ label: 'Naissance', text: '28 avril 1974, Madrid, Espagne' }]);
});
