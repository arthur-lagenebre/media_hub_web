import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HubState } from '../shell/hub-state';
import { HomePage } from './home-page';

it('retire une série de « Reprendre », et dit quand ce n’est pas enregistré', async () => {
  const hub = { settings: () => ({ hide_spoilers: 'show' }) };
  const card = { id: 'e2', item: { id: 's1', type: 'show', title: 'Dark', cover: '' }, title: 'Suite', season: 1, number: 2, total: 0 };

  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: HubState, useValue: hub }],
  });
  const server = TestBed.inject(HttpTestingController);
  const page = TestBed.createComponent(HomePage);
  const root = page.nativeElement as HTMLElement;
  const remove = () => root.querySelector<HTMLButtonElement>('.resumes button')!.click();

  page.detectChanges();
  server.expectOne('/api/home').flush({ continue: [card], libraries: [] });
  await page.whenStable();

  remove();
  server.expectOne('/api/item/s1/dismiss').flush({ error: 'refusé' }, { status: 403, statusText: '' });
  await page.whenStable();
  expect(root.querySelector('[role=alert]')?.textContent).toBe('refusé');

  remove();
  server.expectOne('/api/item/s1/dismiss').flush({ ok: true });
  page.detectChanges();
  server.expectOne('/api/home').flush({ continue: [], libraries: [] });
  await page.whenStable();
  expect(root.querySelector('.resumes')).toBeNull();
});
