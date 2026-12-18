> Copie de « design-front » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

# Front : design et construction des pages

> Session « recherche », 28/11/2026 ; mis à jour après la revue du 28/11. Lié à : [[decisions-architecture]] (ADR-002 Next.js), [[cahier-des-charges]], [[specs-techniques]] (section 7, D-19, D-27).

## Nom et logo (28/11)
- **Nom de l'app : Torii** (portail des sanctuaires japonais, traditionnellement vermillon comme l'accent `brand`). Choisi parmi Shiori, Kiroku (déjà pris par une app de suivi AniList), Torii et Akane ; aucune app de suivi anime/manga trouvée sous ce nom. **Pas de domaine payant pour l'instant** : l'app sera servie sur `torii-app.vercel.app` (`torii.vercel.app` était pris, specs D-37).
- **Logo** : disque vermillon `#d63a1f` dans lequel est découpé un torii au toit relevé (style classique, piliers légèrement évasés) ; logotype « Torii » en Inter 500.
- **Design system et maquettes** : logo ajouté le 28/11 (composant **Logo**, groupe d'assets **Logos**, logo dans la TopBar et la couverture ; maquettes mises à jour). Les artifacts s'appellent désormais « Torii — Design System » et « Torii — Maquettes ».
- **Fichiers** (`torii-logo.zip`, à placer dans `design/logo/` puis `apps/web/public/` à T-100) : `torii-mark.svg` (symbole, découpe transparente), `torii-icon-dark.svg` / `torii-icon-light.svg` (icône carrée), `favicon.svg` (icône sombre), `torii-logo-dark-bg.svg` / `torii-logo-light-bg.svg` (symbole + mot ; le texte SVG demande Inter, à convertir en tracés pour un usage hors de l'app).
- Le nom de travail « Remake AniList » reste dans les documents de spécification ; le renommage (titre du repo, README, `package.json`) se fait à T-100.

## Design system (référence visuelle)
- **Lien** : https://claude.ai/artifact/Jp5Yz7hsMPcAUy88tqEVSn (artifact « Remake AniList — Design System », privé, slug `903e1e8d-8e0b-499e-836a-7346d343b2ef`).
- Contient : tokens (couleurs thème sombre + clair, typographie Inter, espacements, arrondis, ombre, mise en page), brand book (principes, règles d'usage), 7 composants de référence (Button, StatusBadge, SyncIndicator, WorkCard, WorkRow, TopBar, BottomTabBar).
- **Source de vérité visuelle** pour les specs techniques et pour Claude Code : lire son README avant de coder un écran ou un composant ; les tokens deviennent les variables CSS du thème shadcn.
- **Export pour le dépôt** (28/11) : Claude Code ne peut pas lire cet artifact. Un dossier **`design/`** (README, `tokens.json`, fiches et aperçus des composants, `SOURCE.md`) a été exporté et est posé dans le dépôt par T-100 ; T-201 en copie le README dans `packages/ui/README.md` et `tokens.json` dans `packages/ui/tokens/`. Pour changer un token : modifier d'abord le design system, puis recopier `tokens.json`.
- **Évolutions du 28/11** :
  - statut **« en revisionnage / en relecture »** ajouté : token `status-repeating` (même couleur que `status-current`) et icône Lucide `repeat` à la place de la pastille ; StatusBadge à six statuts (specs D-19) ;
  - tokens de l'accent renommés **`brand-*`** (`brand`, `brand-hover`, `brand-text`, `brand-soft`, `on-brand`) pour éviter la collision avec la variable `--accent` de shadcn/ui (specs D-27).
- Reste à ajouter (au fil des maquettes) : panneau latéral d'édition, champs (note, progression, dates), en-tête de fiche, graphiques des stats, écrans vides.

## Maquettes des écrans clés
- **Lien** : https://claude.ai/artifact/11Bzd3ZCVNijoXHJZpkX3p (canevas « Remake AniList — Maquettes », privé, slug `0006c664-57e1-4d56-bb1d-3f51306ee5c3`).
- Écrans : Accueil, Fiche d'une œuvre, Ma liste + panneau d'édition, Stats (desktop) ; Accueil et Ma liste + feuille d'édition (mobile). Thème sombre, données d'exemple.
- Copie des tokens du canevas mise à jour le 28/11 (`brand-*`, `status-repeating`).
- Statut : validées le 28/11.
- **Export pour le dépôt** (18/12) : les écrans sont copiés dans **`design/screens/`** (un fichier par écran, voir son README). Avant, ils n'étaient pas dans le dépôt et les fiches T-309 et T-310 ont été codées sans eux (écart repris par T-320). Pour changer une maquette : modifier d'abord le canevas, puis recopier le fichier.

## Décisions validées
- **Style** : sobre façon Notion / Linear ; anti-modèle : MyAnimeList ; AniList et Trakt appréciés.
- **Thème** : **sombre par défaut** (gris très sombre, pas noir pur), bouton pour passer en clair ; on **ne suit pas** la préférence du système.
- **Accent** : **vermillon / rouge-orangé** (`#d63a1f`, tokens `brand-*`). « Abandonné » en gris (pas de rouge), le rouge est réservé aux erreurs.
- **Statuts** : En cours, Terminé, En pause, Abandonné, Prévu, En revisionnage (anime) / En relecture (manga) ; toujours une pastille ou une icône **et** un libellé.
- **Police** : **Inter**, auto-hébergée via `next/font` (pas d'appel Google Fonts, RGPD).
- **Outils** : **Tailwind CSS + shadcn/ui** (Radix), personnalisés via les tokens pour ne pas ressembler aux autres sites shadcn. **Storybook** pour les composants (stories de tous les états, addon accessibilité, tests en CI).
- **Navigation** : **barre en haut** (logo, Accueil, Découvrir, Ma liste, Stats, recherche toujours visible, indicateur de sync, compte) ; sur mobile, **barre d'onglets en bas**.
- **Espace** : le contenu occupe **toute la largeur** (plafond ~2 000 px pour l'ultra-large) ; grilles de couvertures qui ajoutent des colonnes ; seul le texte long (synopsis) a une largeur limitée. (Reproche principal fait à AniList : espace mal utilisé, tout au centre.)
- **Accueil** : **tableau de bord**, jamais vide : En cours (avec bouton +1), Pour toi (recos), Cette saison, Populaire (selon les sources), mini-stats ; **emplacement prévu** pour « Nouveaux épisodes cette semaine » (suivi = plus tard). Liste vide → onboarding (import MAL ou choix de titres).
- **Édition d'une entrée** : **panneau latéral droit** (option c) ; la liste reste visible, cliquer une autre entrée met le panneau à jour ; sur mobile, feuille qui monte du bas.
- **Fiche** : **bannière TMDB** quand elle existe, sinon **fond flouté tiré de la couverture**.
- **Densité** : au choix dans les réglages (cartes ou lignes compactes).
- **Raccourcis** : pas de palette de commandes ; seulement `/` pour aller à la recherche.
- **Responsive** : **mobile d'abord**, pensé dès le début.
- **Construction des pages** : hiérarchie primitives → composants métier → sections → pages ; pages publiques (fiche, recherche) en Server Components, pages privées (liste, stats) en Client Components lisant Dexie ; quatre états obligatoires par écran (chargement, vide, erreur, hors ligne) ; formulaires react-hook-form + schémas Zod partagés.
