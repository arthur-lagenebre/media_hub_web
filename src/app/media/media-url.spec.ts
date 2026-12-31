import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MediaUrls } from './media-url';

describe('MediaUrls', () => {
  let urls: MediaUrls;

  beforeEach(() => {
    localStorage.setItem('media-hub.session', '{"session":"jeton-de-session","media":"default.abc"}');
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
    urls = TestBed.inject(MediaUrls);
  });

  it('ajoute la largeur et le jeton de média, jamais celui de session', () => {
    expect(urls.of('/img/item/12', 320)).toBe('/img/item/12?w=320&token=default.abc');
  });

  it('garde les paramètres déjà présents', () => {
    expect(urls.of('/media/12/stream?start=60')).toBe('/media/12/stream?start=60&token=default.abc');
  });

  it.each(['/api/home', 'https://ailleurs.example/img/1', '//ailleurs.example/img/1'])('refuse de donner le jeton à %s', (path) => {
    expect(() => urls.of(path)).toThrow();
  });
});
