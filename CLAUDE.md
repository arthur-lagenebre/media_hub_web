# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Interface web de la médiathèque, pour l'ordinateur et la tablette : Angular 22, sans autre bibliothèque. Elle ne parle qu'à `media_hub_api`. Ce qui est fait, le lancement, les jetons et le déploiement : [README.md](README.md).

## Dépôts voisins

- `../media_hub_api` : le serveur, ses routes (`src/*/XxxEndpoints.cs`) et ses schémas (`docs/schemas/`).
- `../media_hub` : l'ancien hub Python ; `docs/api.md` est la référence des routes, `hub/web/` l'ancienne interface.

Ne pas modifier ces dépôts depuis celui-ci : si l'API doit changer, le dire.

## Commandes

```bash
npm test                                      # tout, une fois (vitest sous jsdom)
npm test -- --include src/app/home/cards.spec.ts
npm run build                                 # production : vérifie aussi les types des templates et les budgets
npx prettier --check src scripts proxy.conf.mjs
npm run format                                # corrige le format
npm start                                     # http://localhost:4200, API donnée par HUB_API
```

GitHub Actions relance tests, build et format sur chaque pull request et sur `main` (`.github/workflows/tests.yml`) : garder les mêmes commandes ici, dans `/check` et dans ce fichier.

## Architecture

Chaque dossier de `src/app` est un domaine.

- `api/` : `schema.ts` est généré depuis `api/openapi.json`, ne modifier ni l'un ni l'autre à la main (README, « Types de l'API »). `types.ts` nomme les types utilisés : importer de là, jamais de `schema.ts`. `errorMessage` donne le texte à montrer pour une erreur.
- `session/` : `Session` garde les deux jetons, l'intercepteur ajoute celui de session aux appels `/api/` et ferme la session sur un 401, les gardes `signedIn` et `signedOut` protègent les routes.
- `media/` : `MediaUrls` (et le pipe `mediaUrl`) est le seul endroit qui met un jeton dans une adresse. `Cover` montre une image, avec ses adresses de repli.
- `shell/` : `Shell` est le cadre des pages connectées ; `HubState` lit `/api/state` (bibliothèques, droits, réglages) et renouvelle le jeton. `restoreScroll` : à appeler dans une page qui charge ses données, pour que « Retour » retrouve sa place.
- `home/` : l'accueil. Ce que montre une carte se calcule dans des fonctions pures (`cards.ts`), testées sans composant.
- `library/` : la grille d'une bibliothèque (`/bibliotheque/:id`). Filtres, tri et page vivent dans l'adresse, sous les noms de l'API ; `?group=` la réduit à une saga. Les cartes sont celles de `home/shelf.ts`.
- `search/` : la recherche dans toutes les bibliothèques (`/recherche?q=`) et la page d'une personne (`/personne/:name`, l'API la désigne par son nom). `Results` montre les titres trouvés, par bibliothèque, dans les deux.
- `item/` : la fiche d'un titre (`/titre/:id`), une seule page pour les quatre sortes ; même partage, calculs dans `item.ts`.
- `music/` : la page d'un artiste (`/artiste/:library/:id`) et la musique. `AudioPlayer` est un service, pour que la file continue d'une page à l'autre ; `PlayerBar` la montre en bas de `Shell`. Le lecteur vidéo la met en pause.
- `player/` : le lecteur vidéo (`/lecture/:id`), hors du cadre `Shell`. L'API choisit entre fichier tel quel et flux converti ; un flux converti ne s'avance pas, il se redemande avec `start`, et la position est `base + currentTime`. jsdom ne lit pas de vidéo : essayer un changement dans un navigateur, sur la médiathèque factice avec de vraies vidéos.
- `reader/` : la liseuse (`/livre/:id`), hors du cadre `Shell`. `ReaderPage` porte les commandes, les gestes et la progression ; `Comic` (cbz) et `Novel` (epub) montrent les pages derrière l'interface `Reading`. Un chapitre d'epub est lu par la page, nettoyé et pourvu de jetons par `prepareChapter`, puis posé dans un cadre `sandbox` sans script : ne jamais y ajouter `allow-scripts`. La position d'un roman est « chapitre + part lue », comme dans l'ancienne interface. jsdom ne met pas en page : essayer un changement dans un navigateur.

Les pages se chargent à la demande dans `app.routes.ts`. Aucune ne doit s'appeler `/api`, `/img`, `/media` ou `/book` : ces adresses vont à l'API.

## Règles de travail

- Le jeton de session ne va jamais dans une adresse. Ne pas assouplir la CSP d'`index.html`, ne pas utiliser `innerHTML` sur un texte venu des fichiers.
- Respecter les réglages du compte, dont `hide_spoilers` : attendre `HubState` avant d'afficher ce qu'il peut masquer.
- Jamais d'essai qui écrit sur la vraie médiathèque : utiliser la médiathèque factice (README de `media_hub_api`, « Essai local »).
- Pas de nouvelle dépendance npm sans accord.
- Un test sauté n'est pas un test réussi : le dire. jsdom ne voit pas la mise en page : dire si un changement d'affichage a été regardé dans un navigateur.

## Style

- Composants autonomes, template dans le `.ts`, CSS à côté. État par signaux : `input()`, `computed`, `httpResource` pour lire, `inject()` plutôt que le constructeur, `@Service()` pour un service, `@if` et `@for`.
- `protected` pour ce que seul le template utilise, `private readonly` pour le reste.
- Couleurs et marges par les variables de `styles.css` ; la couleur d'une bibliothèque vient de `data-kind`.
- Accessibilité : titres dans l'ordre, sections étiquetées, `role="alert"` pour une erreur, focus visible, boutons d'au moins 2,75 rem de haut.
- Commentaires, textes affichés, documentation et noms de tests en français ; identifiants en anglais. Un commentaire dit pourquoi, sur une ligne.
