import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HomeShelf } from '../api/types';
import { Cover } from '../media/cover';
import { shelfView } from './cards';

/** Un rayon : des couvertures posées sur une même planche, l'étiquette de chacune en dessous. */
@Component({
  selector: 'app-shelf',
  imports: [Cover, RouterLink],
  styleUrl: './shelf.css',
  host: { '[attr.data-kind]': 'library().kind' },
  template: `
    <h3>{{ label() }}</h3>
    <ul tabindex="0" [attr.aria-label]="label()">
      @for (item of views(); track item.id) {
        <li>
          <a class="card-link" [routerLink]="item.link">
            <app-cover [sources]="item.sources" [title]="item.title" />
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
  readonly items = input.required<HomeShelf['recent']>();

  protected readonly views = computed(() => this.items().map((x) => shelfView(x, this.library())));
}
