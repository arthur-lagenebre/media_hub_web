import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ItemPage } from './item-page';

describe('ItemPage', () => {
  let page: ComponentFixture<ItemPage>;
  let server: HttpTestingController;
  const entry = (id: string) => ({ id, kind: 'video', title: id, summary: '', season: 1, number: 1, duration: 60, format: 'mkv' });
  const show = (changes: object = {}) => ({
    ...{ id: 'i1', type: 'show', title: 'Dark', year: '2017', genres: [], cover: '', resume: null },
    ...{ library: { id: 'series', label: 'Séries', kind: 'shows' }, entries: [entry('e1'), entry('e2')], ...changes },
  });
  const click = (text: string) =>
    [...(page.nativeElement as HTMLElement).querySelectorAll('button')].find((x) => x.textContent?.trim() === text)!.click();

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    server = TestBed.inject(HttpTestingController);
    page = TestBed.createComponent(ItemPage);
    page.componentRef.setInput('id', 'i1');
    page.detectChanges();
    server.expectOne('/api/item/i1').flush(show({ rating: 'up' }));
    await page.whenStable();
  });

  afterEach(() => vi.restoreAllMocks());

  it('marque un épisode vu, puis relit la fiche', () => {
    click('Marquer vu');
    const change = server.expectOne('/api/entry/e1/seen');
    expect(change.request.body).toEqual({ done: true });
    change.flush({ ok: true });
    page.detectChanges();
    server.expectOne('/api/item/i1');
  });

  it('laisse ouverte la saison qu’on vient de finir', async () => {
    const two = (resume: string) => show({ resume, entries: [entry('e1'), { ...entry('e2'), season: 2 }] });
    const opened = () => [...(page.nativeElement as HTMLElement).querySelectorAll('details')].map((x) => x.open);

    page.componentRef.setInput('id', 'i2');
    page.detectChanges();
    server.expectOne('/api/item/i2').flush(two('e1'));
    await page.whenStable();
    expect(opened()).toEqual([true, false]);

    click('Marquer vu');
    server.expectOne('/api/entry/e1/seen').flush({ ok: true });
    page.detectChanges();
    server.expectOne('/api/item/i2').flush(two('e2'));
    await page.whenStable();
    expect(opened()).toEqual([true, false]);
  });

  it('demande avant de changer toute une série', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    click('Tout marquer comme vu');
    server.expectNone('/api/item/i1/seen');

    confirm.mockReturnValue(true);
    click('Tout marquer comme vu');
    expect(server.expectOne('/api/item/i1/seen').request.body).toEqual({ done: true });
  });

  it('change l’avis, ou l’efface quand on le redonne', () => {
    click('Bof');
    expect(server.expectOne('/api/item/i1/rating').request.body).toEqual({ rating: 'mid' });
    click('J’aime');
    expect(server.expectOne('/api/item/i1/rating').request.body).toEqual({ rating: null });
  });

  it('dit pourquoi un changement n’est pas enregistré', async () => {
    click('Bof');
    server.expectOne('/api/item/i1/rating').flush({ error: 'refusé' }, { status: 400, statusText: '' });
    await page.whenStable();
    expect((page.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toBe('refusé');
  });
});
