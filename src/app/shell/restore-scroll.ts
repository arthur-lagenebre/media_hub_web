import { ViewportScroller } from '@angular/common';
import { afterRenderEffect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, Scroll } from '@angular/router';
import { filter } from 'rxjs';

/** Le routeur défile avant l'arrivée des données : « Retour » refait son défilement une fois la page remplie. */
export function restoreScroll(ready: () => boolean): void {
  const viewport = inject(ViewportScroller);
  const scroll = toSignal(inject(Router).events.pipe(filter((x) => x instanceof Scroll)));

  afterRenderEffect(() => {
    const position = scroll()?.position;

    if (position && ready()) viewport.scrollToPosition(position);
  });
}
