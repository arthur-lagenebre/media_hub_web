# media_hub_web

[![Tests](https://github.com/arthur-lagenebre/media_hub_web/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/arthur-lagenebre/media_hub_web/actions/workflows/tests.yml)

L'interface web de [media_hub_api](https://github.com/arthur-lagenebre/media_hub_api), pour l'ordinateur et la tablette. Angular 22, sans autre bibliothèque.

Fait : connexion par jeton, barre des bibliothèques, accueil (Reprendre, avec le retrait d'un titre, derniers ajouts, pas encore vus), cartes qui disent ce qui est vu ou en cours, page d'une bibliothèque (recherche, filtres, tris), recherche dans toutes les bibliothèques, page d'un acteur ou d'un réalisateur, fiche d'un film, d'une série, d'un album ou d'une série de livres, marquer comme vu et donner son avis, lecteur vidéo (reprise, pistes audio, sous-titres texte, épisode suivant), page d'un artiste, lecteur de musique qui continue d'une page à l'autre, liseuse pour les BD et mangas (cbz) et les romans (epub). Les formats cbr, mobi et azw3 ne se lisent pas.

## Lancer

Node 22.22.3 ou plus, et une API qui tourne. En PowerShell :

```powershell
npm ci
$env:HUB_API = "http://<nas>:8081"      # http://127.0.0.1:8080 par défaut
npm start                               # http://localhost:4200
```

`proxy.conf.mjs` envoie `/api`, `/img`, `/media` et `/book` à l'API : le navigateur ne voit qu'une origine.

```powershell
npm test
npm run build                           # dist/media-hub-web/browser
npm run format
```

## Types de l'API

`src/app/api/schema.ts` est généré, ne pas le modifier. `src/app/api/types.ts` nomme les types dont l'interface se sert. Quand l'API change :

```powershell
$env:HUB_USER = "admin"; $env:HUB_PASSWORD = "…"
npm run api:fetch                       # enregistre api/openapi.json
npm run api:types                       # refait schema.ts
Remove-Item Env:HUB_PASSWORD
npm run build                           # montre ce que le changement casse
```

## Les deux jetons

| Jeton | Où il sert | Qui l'ajoute |
| --- | --- | --- |
| session | l'en-tête `Authorization` des appels à `/api/` | `session/session.interceptor.ts` |
| média | `?token=` des images et des fichiers | `media/media-url.ts` |

Le jeton de session ne va jamais dans une adresse. Les deux sont dans `localStorage`, lisibles par tout script de la page : d'où la politique (CSP) d'`index.html`, qui refuse les scripts étrangers. Ne pas l'assouplir, ne pas utiliser `innerHTML` sur un texte venu des fichiers.

## Déployer

Pas encore prêt. L'interface et l'API devront avoir la même origine : `/api`, `/img`, `/media` et `/book` vers l'API, le reste vers les fichiers de `dist`, avec `index.html` pour toute adresse inconnue. Aucune page ne doit porter un de ces quatre noms.
