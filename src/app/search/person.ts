import type { PersonPage } from '../api/types';
import { counted } from '../item/item';

/** Ce que la médiathèque a de cette personne. */
export function personFacts({ roles }: PersonPage): string[] {
  return [
    roles.director ? `À la réalisation de ${counted(roles.director, 'titre')}` : '',
    roles.actor ? `Au casting de ${counted(roles.actor, 'titre')}` : '',
  ].filter(Boolean);
}

/** Sa naissance et sa mort, quand la fiche les dit. */
export function datesOf({ info }: PersonPage): { label: string; text: string }[] {
  const day = (date = '') => (date ? new Date(`${date}T00:00`).toLocaleDateString('fr', { dateStyle: 'long' }) : '');

  return [
    { label: 'Naissance', text: [day(info?.birthday), info?.place_of_birth].filter(Boolean).join(', ') },
    { label: 'Mort', text: day(info?.deathday) },
  ].filter((x) => x.text);
}
