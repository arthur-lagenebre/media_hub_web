import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Session } from '../session/session';
import { AudioPlayer, Track } from './audio-player';

const track = (id: string): Track => ({ id, title: `Piste ${id}`, artist: 'A', album: 'B', item: 'i', cover: '' });

describe('AudioPlayer', () => {
  let audio: HTMLAudioElement;
  let player: AudioPlayer;
  let server: HttpTestingController;

  beforeEach(() => {
    localStorage.setItem('media-hub.session', '{"session":"s1","media":"m1"}');
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
    vi.stubGlobal('Audio', function () {
      return (audio = document.createElement('audio'));
    });
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    player = TestBed.inject(AudioPlayer);
    server = TestBed.inject(HttpTestingController);
    player.play([track('1'), track('2')]);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('ne met que le jeton de média dans l’adresse', () => {
    expect(audio.getAttribute('src')).toBe('/media/1/file?token=m1');
  });

  it('enregistre la piste finie, passe à la suivante et s’arrête au bout', () => {
    audio.dispatchEvent(new Event('ended'));
    expect(server.expectOne('/api/progress').request.body).toMatchObject({ entry: '1', done: true });
    expect(player.track()?.id).toBe('2');

    audio.dispatchEvent(new Event('ended'));
    expect(server.expectOne('/api/progress').request.body).toMatchObject({ entry: '2' });
    expect(player.track()?.id).toBe('2');
  });

  it('saute une piste illisible en le disant, sans la compter comme écoutée', () => {
    audio.dispatchEvent(new Event('error'));

    expect(player.track()?.id).toBe('2');
    expect(player.notice()).toContain('Piste 1');
    server.expectNone('/api/progress');

    audio.dispatchEvent(new Event('error'));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalledTimes(2);
  });

  it('se tait quand la session se ferme', () => {
    TestBed.inject(Session).close();
    TestBed.tick();

    expect(player.track()).toBeUndefined();
    expect(audio.hasAttribute('src')).toBe(false);
  });
});
