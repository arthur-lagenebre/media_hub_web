import { Pipe, PipeTransform, Service, inject } from '@angular/core';
import { Session } from '../session/session';

/** Les largeurs que l'API sait rendre ; elle arrondit les autres à la suivante. */
export type ImageWidth = 160 | 320 | 480 | 720 | 1280;

const FILE_PATHS = ['/img/', '/media/', '/book/', '/api/subs/'];

/** Le seul endroit qui met un jeton dans une adresse : une balise `<img>` ou `<video>` ne peut pas envoyer d'en-tête. */
@Service()
export class MediaUrls {
  private readonly session = inject(Session);

  of(path: string, width?: ImageWidth): string {
    if (!FILE_PATHS.some((x) => path.startsWith(x))) throw new Error(`Pas une adresse de fichier : ${path}`);

    const url = new URL(path, 'http://hub.invalid');
    const token = this.session.mediaToken();

    if (width) url.searchParams.set('w', String(width));
    if (token) url.searchParams.set('token', token);

    return url.pathname + url.search;
  }
}

@Pipe({ name: 'mediaUrl' })
export class MediaUrlPipe implements PipeTransform {
  private readonly urls = inject(MediaUrls);

  transform(path: string, width?: ImageWidth): string {
    return this.urls.of(path, width);
  }
}
