import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { PlayerPage } from './player-page';

const remux = {
  ...{ entry: 'e1', item: 'i1', title: 'Pilote', show: 'Dark', season: 1, number: 1, mode: 'remux', why: [], warning: '', video: null },
  ...{ url: '/media/e1/stream?m=remux&a=0', seekable: false, duration: 3000, resume: 600, audio: [], subs: [], chapters: [] },
  next: { id: 'e2', title: 'Suite', season: 1, number: 2 },
};

describe('PlayerPage', () => {
  let server: HttpTestingController;
  let fixture: ComponentFixture<PlayerPage>;
  let video: HTMLVideoElement;

  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue();
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    server = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(PlayerPage);
    fixture.componentRef.setInput('id', 'e1');
    fixture.detectChanges();
    video = fixture.nativeElement.querySelector('video');
  });

  afterEach(() => vi.unstubAllGlobals());

  const plan = (changes: object = {}) => server.expectOne('/api/play/e1').flush({ ...remux, ...changes });
  const startAt = (start: number) => server.expectOne((x) => x.url === '/api/play/e1/start').flush({ start });
  const reach = (time: number) => {
    Object.defineProperty(video, 'currentTime', { value: time, configurable: true, writable: true });
    video.dispatchEvent(new Event('timeupdate'));
  };
  const sent = () => server.expectOne('/api/progress').request.body;

  it('compte la position d’un flux recopié depuis l’image clé que donne l’API', () => {
    plan();
    startAt(595.5);
    expect(video.getAttribute('src')).toBe('/media/e1/stream?m=remux&a=0&start=595.500');

    reach(30);
    video.dispatchEvent(new Event('pause'));
    expect(sent()).toEqual({ entry: 'e1', position: 625.5, duration: 3000, done: false });
  });

  it('avance dans un fichier lu tel quel sans demander un autre flux', () => {
    plan({ mode: 'direct', seekable: true, url: '/media/e1/file' });
    expect(video.getAttribute('src')).toBe('/media/e1/file');

    video.dispatchEvent(new Event('loadedmetadata'));
    expect(video.currentTime).toBe(600);
  });

  it('redemande un plan plus modeste quand le navigateur refuse la vidéo, au même endroit', () => {
    plan({ mode: 'direct', seekable: true, url: '/media/e1/file' });
    video.dispatchEvent(new Event('error'));

    const again = server.expectOne('/api/play/e1');
    expect(again.request.body.caps.containers).toEqual(['mp4']);
    again.flush(remux);
    expect(server.expectOne((x) => x.url === '/api/play/e1/start').request.params.get('t')).toBe('600.000');
  });

  it('marque vu et enchaîne à la fin, mais pas quand le flux est coupé en route', () => {
    plan();
    startAt(595.5);
    reach(100);
    video.dispatchEvent(new Event('ended'));
    expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('interrompue');

    reach(2400);
    video.dispatchEvent(new Event('ended'));
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/lecture', 'e2'], expect.anything());
    fixture.componentInstance.leave().subscribe();
    expect(sent()).toMatchObject({ entry: 'e1', done: true });
  });

  it('n’enregistre rien avant 20 secondes', () => {
    plan({ resume: 0 });
    reach(10);
    video.dispatchEvent(new Event('pause'));

    server.expectNone('/api/progress');
  });
});
