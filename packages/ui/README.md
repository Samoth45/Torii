# Torii

Le design system de **Torii** (projet de travail « Remake AniList ») : une app de suivi d'anime et de manga, **sobre comme Notion ou Linear**, **sombre par défaut**, avec un seul accent **vermillon**. Cette page est la référence que Claude Code lit avant de coder un écran ou un composant.

> Implémentation prévue : Next.js + **Tailwind CSS + shadcn/ui** (composants copiés dans le repo, construits sur Radix). Les tokens ci-dessous deviennent les variables CSS du thème shadcn ; aucun composant ne garde les couleurs ou arrondis par défaut de shadcn.

## Principes

1. **Toute la largeur.** Le contenu occupe l'écran, pas une colonne centrée. Les grilles de couvertures ajoutent des colonnes quand l'écran s'élargit (`cover-min`, auto-fill), jusqu'au plafond `content-max`. Seule exception : le texte long (synopsis), limité à `measure-text`. C'est la principale différence voulue avec AniList.
2. **Jamais de page vide.** L'accueil est un tableau de bord (En cours avec +1, Pour toi, Cette saison, emplacement « Nouveaux épisodes cette semaine », mini-stats). Liste vide : l'onboarding remplace « En cours ».
3. **Sobre.** Des surfaces grises, des bordures fines (`border`), presque pas d'ombres (`shadow-popover` seulement pour ce qui flotte). La couleur vient des couvertures, pas de l'interface.
4. **Un seul accent, utilisé avec parcimonie.** Le vermillon marque l'action principale, la sélection, la progression. Jamais en grand aplat décoratif.
5. **Local-first visible.** Chaque écran gère quatre états : **chargement** (squelettes en `surface-2`), **vide**, **erreur**, **hors ligne**. L'indicateur de sync est toujours présent dans la barre du haut.
6. **Mobile d'abord.** Sous `breakpoint-md` : barre du haut réduite, navigation dans une barre d'onglets en bas, panneau latéral transformé en feuille qui monte du bas.

## Thèmes

- **Sombre par défaut**, même si le système est en clair (on ne suit pas `prefers-color-scheme`). Un bouton bascule vers le **clair** ; le choix est mémorisé dans les préférences.
- Le fond n'est jamais noir pur : `bg` est un gris très sombre, les surfaces montent par paliers (`surface-1` → `surface-3`).

## Couleurs : règles

- **Texte** : `text` (principal), `text-muted` (secondaire, ex. titre par défaut), `text-subtle` (tertiaire, ≥ 12 px). Tous ≥ 4,5:1 sur `bg` et `surface-1` dans les deux thèmes.
- **Accent (tokens `brand-*`)** : le vermillon s'appelle `brand` dans les tokens, pour ne pas entrer en collision avec la variable `--accent` de shadcn/ui (qui désigne un fond de survol). `brand` en fond (texte `on-brand`, 4,7:1), `brand-hover` au survol (plus sombre), `brand-text` quand l'accent est du texte ou une icône, `brand-soft` pour un fond sélectionné.
- **Statuts** : une couleur par statut, affichée en **pastille** à côté d'un **libellé en `text`**. La couleur n'est jamais le seul indice. « Abandonné » est **gris** (`status-dropped`) pour ne pas se confondre avec l'accent ni avec `danger`.
- **Danger** : `danger` uniquement pour les erreurs et les actions destructrices.

| Statut | Token | Libellé FR / EN |
|---|---|---|
| En cours | `status-current` | En cours / Watching, Reading |
| Terminé | `status-completed` | Terminé / Completed |
| En pause | `status-paused` | En pause / Paused |
| Abandonné | `status-dropped` | Abandonné / Dropped |
| Prévu | `status-planning` | Prévu / Planning |
| En revisionnage | `status-repeating` (= `status-current`) + icône `repeat` | En revisionnage, En relecture / Rewatching, Rereading |

« En revisionnage » partage la couleur de « En cours » : la différence se fait par l'**icône Lucide `repeat`** à la place de la pastille, en plus du libellé.

## Typographie

- **Inter** partout (titres et texte). Dans l'app, elle est **auto-hébergée via `next/font`** : aucun appel à Google Fonts (RGPD). Les aperçus de cette page la chargent depuis Google Fonts uniquement pour l'affichage.
- Styles : `display`, `h1`, `h2`, `h3` pour les titres ; `body-lg` (synopsis), `body` (défaut), `body-strong` (titre d'œuvre), `small` (titre par défaut), `caption` (badges, compteurs), `overline` (sur-titres, avec parcimonie).
- **Titres d'œuvres** (ADR-014) : titre principal dans la langue de l'interface en `body-strong` / `text`, et **titre par défaut** en dessous en `small` / `text-muted`, sauf s'il est identique. Deux lignes maximum, coupées par une ellipse.

## Espacements, arrondis, mise en page

- Échelle de 4 px : `space-1` à `space-12`. Marges de page (utilitaire `px-page`, D-52) : `space-4` (mobile), `space-8` (à partir de `breakpoint-md`), `space-12` (très grand écran, à partir de `breakpoint-2xl` = 1536 px).
- Arrondis : `radius-sm` (badges), `radius-md` (boutons, champs, couvertures), `radius-lg` (cartes, panneau), `radius-full` (pastilles, avatar).
- **Barre du haut** (`topbar-height`) : logo Torii (lockup ; symbole seul sur mobile), navigation (Accueil, Découvrir, Ma liste, Stats), recherche toujours visible (touche `/` pour y aller), indicateur de sync, avatar / réglages.
- **Panneau latéral droit** (`panel-width`) : édition d'une entrée de liste (statut, note, progression, dates) sans quitter la liste. Cliquer une autre entrée met le panneau à jour sans le fermer.
- **Couvertures** en `cover-ratio` 2:3. Image manquante : repli neutre en `surface-2` (jamais d'image cassée).
- **Fiche** : bannière TMDB quand elle existe, sinon fond flouté tiré de la couverture, avec un voile `overlay` pour la lisibilité du titre.
- **Densité** au choix de l'utilisateur (réglages) : **cartes** (grille de couvertures) ou **compacte** (lignes, voir WorkRow).

## Composants

Les aperçus ci-dessous sont des références visuelles statiques, pas le code final (qui sera en shadcn/ui + Tailwind). Chaque composant de l'app aura ses **stories Storybook** pour tous ses états, y compris chargement, vide, erreur et hors ligne.

- **Button** : principal (accent), secondaire, discret, danger.
- **StatusBadge** : pastille (ou icône repeat) + libellé, pour les six statuts.
- **SyncIndicator** : à jour, synchronisation, hors ligne, erreur.
- **WorkCard** : carte d'œuvre (couverture, titres, statut, progression, bouton +1).
- **WorkRow** : ligne d'œuvre pour la densité compacte.
- **TopBar** et **BottomTabBar** : navigation desktop et mobile.
- **Logo** : lockup, symbole seul, icône d'app.

## Logo

Un **disque vermillon** (`brand`) dans lequel est **découpé un torii** au toit relevé ; à côté, le mot **« Torii » en Inter 600**, couleur `text`. Le torii est une découpe transparente : le symbole se pose sur toutes les surfaces, dans les deux thèmes, sans variante de couleur. Trois usages (composant **Logo**) : `lockup` dans la barre du haut desktop, `mark` seul sur mobile et en favicon, `icon` (carré arrondi) pour l'icône d'app. Symbole ≥ 16 px ; jamais recoloré, jamais d'ombre. Fichiers dans le groupe d'assets **Logos**.

## Iconographie

Icônes **Lucide** (celles de shadcn/ui), trait de 1,5 à 2 px, taille 16 ou 20 px, couleur `text-muted` par défaut, `brand-text` quand actif. Pas d'emoji dans l'interface. 

## Ton et contenu

- Interface en **français et anglais**, libellés courts, tutoiement évité (formulations neutres : « Ajouter à ma liste », « Reprendre »).
- Les erreurs disent ce qui se passe et quoi faire (« Hors ligne : tes modifications seront envoyées au retour du réseau »).
- Les nombres : « 12 / 24 ép. », « 3 j 4 h » pour le temps passé.

## Accessibilité

Contraste ≥ 4,5:1 pour le texte (3:1 pour les bordures de contrôles, icônes et focus), focus clavier toujours visible (`focus-ring`), statuts jamais signalés par la couleur seule, cibles tactiles de 40 px minimum sur mobile. Vérifié par axe-core (ADR-026).
