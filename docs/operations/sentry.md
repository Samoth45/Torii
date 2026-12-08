# Sentry : mise en place et contrôle (T-110)

Réf. : ADR-024, D-43, D-48, specs 7.6 et 8.5, V-05. Région de données **UE** uniquement.

## 1. Organisation et projets

1. Organisation **`samoth45`**, région **EU** (`de.sentry.io`, Francfort), déjà utilisée par V-05. La région ne peut plus changer. Le projet de test `torii-v05-check` de V-05 est conservé.
2. Offre **Developer** (gratuite).
3. Deux projets, **créés le 06/12/2026** par la CLI Sentry : `torii-web` (plateforme `javascript-nextjs`) et `torii-api` (plateforme `node-nestjs`). Un seul jeu de projets pour la recette et la prod, distinguées par `environment` (`staging`, `prod`).

## 2. Réglages de l'organisation (specs 8.5)

Organization Settings > Security & Privacy :
- **Data Scrubber** et **Use Default Scrubbers** activés.
- **Prevent Storing of IP Addresses** activé.
- **Advanced Data Scrubbing** : règle `[Remove] [Anything] from [$user.geo.**]`.

Organization Settings > General : **Hide AI Features** activé.

**Posés le 06/12/2026** par l'API Sentry (`PUT /organizations/samoth45/`), puis relus : `dataScrubber`, `dataScrubberDefaults`, `scrubIPAddresses` et `hideAiFeatures` à `true`, `relayPiiConfig` avec la règle sur `$user.geo.**`.

## 3. Jetons et variables

- **DSN** : Project Settings > Client Keys. Chaque DSN doit finir en `.ingest.de.sentry.io/<id>` : sinon l'API refuse de démarrer et le front laisse Sentry éteint.
- **Jeton d'envoi des source maps** : Organization Settings > Auth Tokens, jeton d'organisation (portée `project:releases`).

Projet Vercel `torii-app` (Preview et Production) :

| Variable | Type | Valeur |
|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | Config | DSN du projet `torii-web` |
| `SENTRY_ORG` | Config | `samoth45` |
| `SENTRY_PROJECT` | Config | `torii-web` |

Projet Vercel `torii-app-api` (Preview et Production) : `SENTRY_DSN` (Config), DSN du projet `torii-api`.

**Posées le 06/12/2026** avec la CLI Vercel 68.6.0, les valeurs lues dans `.env` et passées par un tube, sans affichage. Relues par `vercel env ls` (noms, types et environnements).

**`SENTRY_AUTH_TOKEN` est un secret GitHub**, pas une variable Vercel. Le front est construit dans GitHub Actions après `vercel pull`, qui ne peut pas lire les variables Secret de Vercel : il écrit `[SENSITIVE]` à la place, et Sentry répond 401 (constaté au premier déploiement de recette, 06/12/2026). L'action `vercel-deploy` retire cette valeur de remplacement et passe le secret GitHub au build, pour la recette et la prod seulement. La copie posée dans Vercel ne sert à rien et peut être supprimée.

Les aperçus de PR partagent l'environnement Preview : ils envoient donc leurs erreurs avec `environment: preview`.

## 4. Contrôle d'acceptation (CA de T-110)

Après un déploiement de recette :
1. Ouvrir la recette dans un navigateur, puis dans la console : `setTimeout(() => { throw new Error('T-110-check jane@example.com /works/12345?token=x') })`.
2. Créer un jeton personnel (User Settings > Personal Tokens, portées `org:read`, `project:read` et `event:read`), à supprimer après le contrôle.
3. Depuis `docs/operations/scripts/sentry-check/` : `SENTRY_CHECK_TOKEN=… node sentry-check.mjs samoth45 torii-web`.
4. Le script relit les réglages de l'organisation et l'événement stocké. Il échoue s'il trouve une IP, `user.geo`, un cookie, un corps, une URL réelle ou un user agent. Il vérifie aussi « Hide AI Features » (champ `hideAiFeatures`).
5. Vérifier que les source maps ne sont pas servies : `curl -sI https://<STAGING_WEB_DOMAIN>/_next/static/chunks/<un fichier>.js.map` doit répondre 404. Elles apparaissent dans Project Settings > Source Maps du projet `torii-web`.
6. Reporter la date et le résultat ci-dessous.

| Date | Projet | Résultat du script | Source maps |
|---|---|---|---|
| 06/12/2026 | `torii-web` | tous les contrôles `ok` (événement `4f4a9086`, release `e054b18`) | 2 lots envoyés pour la release `e054b18`, aucun `.map` parmi les 569 fichiers du déploiement (API Vercel) |
| 06/12/2026 | `torii-api` | réglages de l'organisation `ok` (communs aux deux projets), pas d'événement (voir ci-dessous) | sans objet |

**Constats du 06/12/2026** :
- Dans le navigateur du porteur du projet, l'envoi vers Sentry a échoué sans atteindre Sentry (statistiques d'ingestion vides). Cause probable : un bloqueur. Le corps exact de la requête, copié depuis l'onglet Réseau, a été renvoyé tel quel depuis le conteneur : Sentry l'a accepté (200), puis le script a relu l'événement stocké. Ce corps était déjà nettoyé (message `T-110-check [email] /works/[id]`, `request` = `{"url":"/"}`, pas de `user`, `infer_ip: never`). Les visiteurs qui bloquent Sentry n'envoient pas d'erreurs : c'est accepté, le tunnel qui contournerait les bloqueurs est exclu (D-43).
- `user.geo` est stocké comme un objet vide : la règle de l'organisation retire ville, pays, région et subdivision (`_meta` les marque retirés par `organization:0`). Le script accepte donc un objet vide.
- L'`environment` du navigateur valait `dev` sur la recette, car `APP_ENV` n'était passé qu'à l'exécution. L'action `vercel-deploy` le pose désormais aussi pour le build.

Pour l'API, provoquer une erreur 500 en recette n'est pas possible sans route dédiée. Le contrôle de l'API se limite aux réglages de l'organisation (communs aux deux projets) et au test `[NFR-RGPD-08] error reports contain no personal data` de `apps/api`, qui capture un vrai événement du SDK.
