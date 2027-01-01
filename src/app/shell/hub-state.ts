import { httpResource } from '@angular/common/http';
import { Service, computed, effect, inject } from '@angular/core';
import type { StateView } from '../api/types';
import { Session } from '../session/session';

/** L'état du serveur pour ce compte : ses bibliothèques, ses droits et ses réglages. */
@Service()
export class HubState {
  private readonly session = inject(Session);
  private readonly state = httpResource<StateView>(() => (this.session.isOpen() ? '/api/state' : undefined));

  readonly value = computed(() => (this.state.hasValue() ? this.state.value() : undefined));
  readonly error = this.state.error;
  readonly libraries = computed(() => this.value()?.libraries ?? []);
  readonly settings = computed(() => this.value()?.settings);

  reload(): void {
    this.state.reload();
  }

  constructor() {
    effect(() => {
      const token = this.value()?.token;

      if (token) this.session.renew(token);
    });
  }
}
