import { Component, booleanAttribute, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HomeShelf, LibraryPage } from '../api/types';
import { Cover } from '../media/cover';
import { shelfView } from './cards';

/** Un rayon : des couvertures posées sur une même planche, l'étiquette de chacune en dessous. */
@Component({
  selector: 'app-shelf',
  imports: [Cover, RouterLink],
  styleUrl: './shelf.css',
  host: { '[attr.data-kind]': 'library().kind' },
  template: `
    @if (!grid()) {
      <h3>{{ label() }}</h3>
    }
    <ul [class.grid]="grid()" [attr.tabindex]="grid() ? null : 0" [attr.aria-label]="label()">
      @for (item of views(); track item.id) {
        <li>
          <a class="card-link" [routerLink]="item.link" [queryParams]="item.params">
            <app-cover [sources]="item.sources" [title]="item.title" />
            @if (item.mark) {
              <p class="mark">{{ item.mark }}</p>
            }
            <p class="title">{{ item.title }}</p>
            <p class="detail">{{ item.detail }}</p>
          </a>
        </li>
      }
    </ul>
  `,
})
export class Shelf {
  readonly label = input.required<string>();
  readonly library = input.required<Pick<HomeShelf, 'id' | 'kind'>>();
  readonly items = input.required<LibraryPage['items']>();
  /** Toutes les cartes sur plusieurs planches, sans défilement ni titre : la page a déjà le sien. */
  readonly grid = input(false, { transform: booleanAttribute });

  protected readonly views = computed(() => this.items().map((x) => shelfView(x, this.library())));
}
