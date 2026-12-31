import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Session } from './session';
import { sessionInterceptor } from './session.interceptor';

const KEY = 'media-hub.session';

describe('Session', () => {
  let http: HttpClient;
  let server: HttpTestingController;
  let session: Session;

  function start(kept?: string) {
    localStorage.clear();
    if (kept) localStorage.setItem(KEY, kept);

    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([sessionInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    server = TestBed.inject(HttpTestingController);
    session = TestBed.inject(Session);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  }

  afterEach(() => server.verify());

  it('garde les deux jetons rendus par la connexion', () => {
    start();
    session.open('admin', 'secret').subscribe();
    const request = server.expectOne('/api/token');

    expect(request.request.body).toEqual({ user: 'admin', password: 'secret' });
    request.flush({ token: 's1', media_token: 'm1' });

    expect(session.token()).toBe('s1');
    expect(session.mediaToken()).toBe('m1');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ session: 's1', media: 'm1' });
  });

  it('se rouvre avec ce que le navigateur a gardé, et ignore ce qui est abîmé', () => {
    start('{"session":"s1","media":"m1"}');
    expect(session.isOpen()).toBe(true);

    TestBed.resetTestingModule();
    start('{"session":');
    expect(session.isOpen()).toBe(false);
  });

  it('remplace le jeton de session sans toucher au jeton de média', () => {
    start('{"session":"s1","media":"m1"}');
    session.renew('s2');

    expect([session.token(), session.mediaToken()]).toEqual(['s2', 'm1']);
  });

  it('ne présente le jeton de session qu’à l’API', () => {
    start('{"session":"s1","media":"m1"}');
    for (const url of ['/api/home', '/api/token', '/icon.svg', 'https://ailleurs.example/api/home']) http.get(url).subscribe();

    const sent = (url: string) => server.expectOne(url).request.headers.get('Authorization');
    expect(sent('/api/home')).toBe('Bearer s1');
    expect(sent('/api/token')).toBeNull();
    expect(sent('/icon.svg')).toBeNull();
    expect(sent('https://ailleurs.example/api/home')).toBeNull();
  });

  it('ferme la session sur un 401 et ramène à la connexion', () => {
    start('{"session":"s1","media":"m1"}');
    http.get('/api/home').subscribe({ error: () => undefined });
    server.expectOne('/api/home').flush({ error: 'connexion requise' }, { status: 401, statusText: 'Unauthorized' });

    expect(session.isOpen()).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/connexion'], { queryParams: {} });
  });

  it('garde la session ouverte depuis quand un ancien jeton est refusé en retard', () => {
    start('{"session":"s1","media":"m1"}');
    http.get('/api/home').subscribe({ error: () => undefined });
    session.renew('s2');
    server.expectOne('/api/home').flush({ error: 'connexion requise' }, { status: 401, statusText: 'Unauthorized' });

    expect(session.token()).toBe('s2');
  });
});
