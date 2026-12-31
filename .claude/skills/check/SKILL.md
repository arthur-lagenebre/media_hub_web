---
name: check
description: >
  Vérifie le travail en cours : tests, compilation de production et format.
  Use when the user runs /check or asks to "vérifier" ou "tester" le travail.
---

# check

Le contrôle d'un lot en cours. Les règles et les commandes de base sont dans `CLAUDE.md`.

## Étapes

1. **Ce qui a changé** : `git diff --name-only main` plus `git status --short`. Si le dossier n'est pas un dépôt git, pars des fichiers modifiés dans la conversation, ou demande.
2. **Tester** : `npm test`, en entier.
3. **Compiler** : `npm run build`. C'est lui qui vérifie les types des templates et les budgets de taille ; un avertissement se rapporte.
4. **Format** : `npx prettier --check src scripts proxy.conf.mjs`, qui ne modifie rien.
5. **Rendre compte** avec les chiffres exacts : tests réussis, échoués, **sautés** ; avertissements ; fichiers mal formatés. Un test sauté n'est pas un test réussi : dis-le.
6. Si l'affichage a changé, dis s'il a été regardé dans un navigateur : les tests tournent sous jsdom et ne voient ni la mise en page ni la lecture des médias.

## Garde-fous

- Ne modifie ni test ni code pour faire passer le contrôle : rapporte.
