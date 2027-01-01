import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReaderPage } from './reader-page';

describe('ReaderPage', () => {
  let page: ComponentFixture<ReaderPage>;
  let server: HttpTestingController;
  const press = (key: string) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    page.detectChanges();
  };
  const shown = () => (page.nativeElement as HTMLElement).querySelector('.heading p')?.textContent;
  const open = (book: object) => {
    page = TestBed.createComponent(ReaderPage);
    page.componentRef.setInput('id', 'b1');
    page.detectChanges();
    server.expectOne('/api/book/b1').flush({ id: 'b1', item: 's1', title: 'Tome 01', position: 0, next: null, file: '', ...book });
    page.detectChanges();
  };
  const comic = { format: 'cbz', pages: 3, page_url: '/book/b1/page/{n}' };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    server = TestBed.inject(HttpTestingController);
  });

  it('n’enregistre rien pour un livre seulement ouvert, puis la page atteinte', () => {
    open(comic);
    page.componentInstance.leave().subscribe();
    server.expectNone('/api/progress');

    press('ArrowRight');
    expect(shown()).toBe('Page 2 sur 3');
    page.componentInstance.leave().subscribe();
    expect(server.expectOne('/api/progress').request.body).toEqual({ entry: 'b1', position: 1, duration: 3 });
  });

  it('suit le sens d’un manga, et ne passe au volume suivant qu’à la seconde demande', () => {
    open({ ...comic, rtl: true, position: 1, next: { id: 'b2', title: 'Tome 02' } });
    const next = vi.spyOn(page.componentInstance as never as { goNext(): void }, 'goNext').mockReturnValue();

    press('ArrowLeft');
    expect(shown()).toBe('Page 3 sur 3');
    press('ArrowLeft');
    expect(next).not.toHaveBeenCalled();
    press('ArrowLeft');
    expect(next).toHaveBeenCalledOnce();
  });

  it('dit qu’un format ne se lit pas', () => {
    open({ format: 'cbr', readable: false });
    expect((page.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('cbr');
  });
});
