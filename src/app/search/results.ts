import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HomeShelf, SearchPage } from '../api/types';
import { Shelf } from '../home/shelf';

/** L'API s'arrête là pour chaque bibliothèque d'une recherche. */
const MOST = 40;

/** Des titres trouvés, rangés par bibliothèque. */
@Component({
  selector: 'app-results',
  imports: [RouterLink, Shelf],
  styleUrl: './results.css',
  template: `
    @for (library of results(); track library.id) {
      <section [attr.aria-labelledby]="library.id + '-titre'">
        <h2 [id]="library.id + '-titre'">
          {{ library.label }} <span>{{ library.items.length }}{{ q() && library.items.length >= most ? ' premiers' : '' }}</span>
        </h2>
        <app-shelf grid [label]="library.label" [library]="shelfOf(library)" [items]="library.items" />
        @if (q() && library.items.length >= most) {
          <a class="more" [routerLink]="['/bibliotheque', library.id]" [queryParams]="{ q: q() }">Tout voir dans {{ library.label }}</a>
        }
      </section>
    }
  `,
})
export class Results {
  readonly results = input.required<SearchPage['results']>();
  /** Le texte cherché, pour poursuivre dans une bibliothèque quand la liste est coupée. */
  readonly q = input('');

  protected readonly most = MOST;

  /** L'API décrit ici la sorte de bibliothèque comme un simple texte. */
  protected shelfOf(library: SearchPage['results'][number]): Pick<HomeShelf, 'id' | 'kind'> {
    return { id: library.id, kind: library.kind as HomeShelf['kind'] };
  }
}
