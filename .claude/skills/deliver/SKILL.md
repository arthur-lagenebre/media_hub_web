---
name: deliver
description: >
  Livre le travail en cours : vérifications, branche, commits, push et pull
  request au format du dépôt. Use only when the user runs /deliver or explicitly
  asks to commit, push or open a PR.
disable-model-invocation: true
---

# deliver

Comme media_hub_api, le dépôt avance par **branches thématiques** fusionnées par pull request sur `main`. `/deliver` vaut accord de l'utilisateur pour pousser et ouvrir **cette** PR, pas les suivantes.

## Étapes

0. **Dépôt git ?** Si le dossier n'est pas un dépôt git ou n'a pas de distant, arrête-toi et dis-le : créer le dépôt et le distant GitHub est la décision de l'utilisateur.
1. **Vérifier** : les étapes de `/check`. Rapporte les chiffres exacts et ne continue pas si un point bloque.
2. **Documentation** : relis tout ce que la PR contient (`git diff main`, et les fichiers non suivis de `git status`, que ce diff ne montre pas).
   - une page livrée, une commande, une variable d'environnement, les jetons, le déploiement : `README.md` ;
   - une règle de travail, une convention, l'architecture décrite à Claude : `CLAUDE.md`.

   Corrige ce qui est devenu faux ou manque, sans reformuler le reste. Rapporte les documents mis à jour, ou « aucune doc à changer » avec la raison.
3. **Branche** : si on est sur `main`, crée d'abord une branche courte en kebab-case qui nomme le sujet. Jamais de commit direct sur `main`.
4. **Commits** : petits, ordonnés, un sujet chacun. Message **en français**, titre `<Sujet> : <ce qui change>`, puis trois paragraphes :
   - **Pourquoi** : le besoin ou le défaut, tel que l'utilisateur l'a vu ;
   - **Quoi** : ce qui change ;
   - **Preuve** : les tests ajoutés et les totaux de `npm test`, le build, l'essai dans un navigateur s'il a eu lieu.
   Termine par la ligne d'attribution demandée par l'environnement.
5. **Ne commite jamais** un secret, un jeton, `node_modules/`, `dist/`, `.angular/` ni `.claude/settings.local.json`. Relis `git status` avant `git add` et ajoute les fichiers un par un, pas `git add -A`.
6. **Push** de la branche (`git push -u origin <branche>`), puis **PR** vers `main` avec `gh pr create` : titre dans la même forme que les commits, description qui dit le *pourquoi*, ce qui change pour l'utilisateur, la preuve et les limites connues. Si le travail vient de cartes du backlog Notion, ajoute pour chacune une ligne `Carte Notion : <lien>` : `/merged` s'en sert. Termine par la ligne d'attribution demandée par l'environnement.
7. **CI** : s'il y a des vérifications sur la PR, attends-les (`gh pr checks <numéro> --watch --interval 30`) et rapporte leur état. S'il n'y en a pas, dis que seules les vérifications locales ont tourné.
8. Donne le lien de la PR. Ne fusionne pas : c'est à l'utilisateur de le faire (ensuite, `/merged`).

## Garde-fous

- Pas de `--force`, pas de `--no-verify`, pas de réécriture d'un historique déjà poussé.
- Rien ne se modifie ni ne se commite dans `../media_hub_api` ou `../media_hub` : si la PR dépend d'un changement là-bas, dis-le.
- Si une vérification échoue après le push, rapporte l'échec et sa cause (`gh run view --log-failed`) au lieu de pousser un correctif à l'aveugle.
