> Copie de « specs-techniques, section 7 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 7. Front (apps/web + packages/ui)

### 7.1 Pages (App Router)
| Route | Rendu | Contenu | Exigences |
|---|---|---|---|
| `/` | Server (sections publiques) + Client (sections perso) | tableau de bord : En cours (+1), Pour toi, Cette saison, Populaire, mini-stats, emplacement « Nouveaux épisodes » ; onboarding si liste vide | UI-06, RECO-04 |
| `/discover` | Server | recherche + filtres (état dans l'URL) | DISC-01, DISC-02 |
| `/discover/seasons/[year]/[season]` | Server | saison, œuvres par format ; `/discover/seasons` redirige vers la saison en cours | DISC-03 |
| `/discover/rankings/anime`, `/discover/rankings/manga` | Server | classements | DISC-04, DISC-05 |
| `/discover/popular` | Server | populaire | DISC-06 |
| `/anime/[id]`, `/manga/[mangadexId]` | Server + îlots Client | fiche | CAT-01…08, DISPO-* |
| `/studios/[slug]`, `/authors/[mangadexId]` | Server | œuvres d'un studio / auteur, `slug` = nom normalisé encodé (4.3) | CAT-05 |
| `/list` | Client (Dexie) | liste + panneau d'édition (`?entry=<workId>`) ; `?type&status&sort` | LIST-*, UI-07, UI-08 |
| `/stats` | Client (Dexie) | stats | STAT-* |
| `/import` | Client | import MAL (assistant, reprise) | IO-01…04 |
| `/welcome` | Client | onboarding de notation | RECO-04 |
| `/settings` | Client | préférences, export / import JSON, compte, suppression | PREF-*, IO-05/06, ACC-06 |
| `/auth/done`, `/auth/error` | Client | fusion après connexion ; erreurs OAuth | ACC-04/05 |
| `/legal/notice`, `/legal/privacy`, `/legal/terms`, `/sources` | Server (MDX FR/EN) | pages légales | LEG-* |

- `proxy.ts` : réécriture `/api/*` + `x-proxy-secret` (D-02) + `x-client-ip` via `ipAddress()` (D-26) + en recette et dans les aperçus `x-vercel-protection-bypass` (D-28). Les cookies `theme` et `locale` n'y passent pas : le thème est lu par `app/layout.tsx` (D-14), la langue par `src/i18n/request.ts` (D-13). Sur les pages : CSP avec nonce par vue (D-49). Avec `AUTH_ENABLED=false` (aperçus), les boutons de connexion sont masqués.
- `app/layout.tsx` : Inter via `next/font/google` (téléchargée au build, auto-hébergée, variable `--font-inter` reprise par `--font-sans` dans `app/globals.css`, T-209), `data-theme` lu du cookie `theme` au rendu serveur, sombre par défaut sans suivre le système (D-14, T-203 : `src/features/theme/`, action `setTheme`, cookie d'un an), styles du design system (`app/globals.css` importe `@torii/ui/styles/globals.css`, Tailwind par `@tailwindcss/postcss`), `NextIntlClientProvider`, `QueryClientProvider` de TanStack Query (`src/features/query/`, un client par onglet, D-22), `TopBar` / `BottomTabBar`, un seul `<main>` pleine largeur plafonné à `content-max` avec les marges `px-page` (UI-05, D-52 : les pages n'en rendent pas d'autre), `Footer`, `SyncProvider` (démarre le moteur si `meta.mode = 'account'`).

### 7.2 Composants
**Primitives** (`packages/ui/src/primitives`, shadcn/ui restylés) : Button, Input, Textarea, Select, Combobox, Dialog, Sheet, DropdownMenu, Popover, Tabs, Tooltip, Toast (Sonner), Skeleton, Switch, Badge, Progress, Chart.
- Mise en œuvre (T-204) : un dossier par primitive (`src/primitives/<Nom>/`, stories à côté), sur `radix-ui`, `sonner` et `cmdk`. Chart est reporté à T-802, son premier usage (Recharts, D-21).
  - Combobox suit le modèle de shadcn/ui : un Popover qui contient une liste Command (cmdk, aussi exportée). Sans option, la fenêtre n'affiche que le message vide (une liste vide n'est pas un ARIA valide).
  - Sonner insère sa feuille de style sans nonce : la CSP l'autorise par empreinte (D-49, `@torii/ui/csp`). Après une montée de version de Sonner, recopier la nouvelle empreinte que donne l'échec du test `csp.test.ts`.
  - Aucun texte en dur : les noms accessibles que les bibliothèques fourniraient en anglais sont des props traduites (`closeLabel` de Dialog et Sheet, `labels` de Toaster et Combobox, `label` de CommandList). Le bouton ✕ n'apparaît qu'avec `closeLabel`.
  - Focus (NFR-A11Y-01) : contour 2 px `focus-ring` décalé de 2 px (`focusRing`, `src/lib/focus.ts`). Dans un menu ou une liste, l'élément en surbrillance prend le fond de survol et le même contour, dessiné à l'intérieur (`itemFocus`).
  - Cibles tactiles : la taille visuelle du design system reste (36 px, 28 px en `sm`). Sous `breakpoint-md`, l'utilitaire `touch-target` (`globals.css`) ajoute une zone de clic invisible de 40 × 40 px au moins. Les champs montent à 40 px sur mobile, les éléments de menu aussi.
  - Les variables que Radix calcule à l'exécution (`--radix-select-content-available-height`…) passent par des utilitaires nommés de `globals.css` (`max-h-radix-select`…), pas par des valeurs arbitraires.
  - Tests : `Primitives/Accessibility` tabule sur toutes les primitives interactives (`[NFR-A11Y-01]`), vérifie rôles et noms (`[NFR-A11Y-03]`) et les zones tactiles à 360 px. Chaque primitive interactive a une story `Keyboard` avec `play`.
  - Les stories `Open` de Select et DropdownMenu coupent la seule règle axe `aria-hidden-focus` : Radix masque la page derrière la liste ouverte et y piège le focus, axe signale quand même le déclencheur. Les stories `Keyboard` ouvrent et ferment la liste avec toutes les règles.

**Composants d'œuvre** (T-206, `src/components/<Nom>/`) :
- `WorkTitle` applique LANG-02 avec `resolveWorkTitle` (fonction pure, testée en Node). Les titres vides ou faits d'espaces comptent comme inconnus. « Identique » veut dire égal après suppression des espaces de début et de fin (sans ignorer la casse).
- `CoverImage` affiche le repli neutre si l'URL manque, si c'est une image par défaut du socle (7.6, `PLACEHOLDER_COVER_URLS`) ou si l'image échoue (`onerror`). L'image est décorative (`alt=""`) : le titre voisin nomme l'œuvre.
- `WorkGrid` utilise l'utilitaire `grid-cols-covers` (`globals.css`), plafonné à `content-max`. Largeur minimale d'une carte : `cover-min-sm` (100 px) sous `breakpoint-md`, soit trois colonnes à 360 px comme les maquettes mobiles, puis `cover-min` (160 px). Token ajouté par T-311 dans `design/tokens.json`, à reporter dans le design system de claude.ai.
- `WorkCard` accepte un rang (`rank`, T-312), affiché en badge en bas à gauche de la couverture.
- `WorkCard` et `WorkRow` s'ouvrent par le titre principal, étendu à toute la carte ou la ligne : lien vers la fiche (`href`, avec le `Link` de l'app en `linkComponent`) ou bouton qui ouvre le panneau d'édition (`onOpen`). Le nom accessible du bouton **+1** est « +1 » suivi du libellé traduit (« Épisode suivant »), pour contenir le texte visible (règle axe `label-content-name-mismatch`).
- Les textes formatés (métadonnées, note, progression « ch. 214 / ? ») viennent de l'appelant. `WorkRowList` porte l'en-tête des colonnes. Le tri arrive avec la page « Ma liste ».

**Navigation** (T-207, `src/components/<Nom>/`) :
- `SectionNav` (T-312) : liens entre les pages d'une même section, un `<nav>` nommé avec `aria-current="page"`, pas des onglets ARIA. Variante `bar` (soulignée) sous le titre des pages de Découvrir, variante `segmented` pour un choix dans une page (Anime / Manga). Une seule ligne : trop étroit, la barre défile seule (UI-10). Liens de 40 px de haut.
- `Logo` : variantes `lockup` et `mark`, symbole en SVG inline avec un masque par instance (`useId`), mot « Torii » en texte (`BRAND_NAME`, jamais traduit).
- `TopBar` reçoit les entrées (`NavItem`), la page active, le champ de recherche et un emplacement `actions` à droite. Au MVP, `actions` porte la bascule de thème. L'indicateur de sync et le menu du compte (« Se connecter » en invité) y arrivent avec T-503. Sous `breakpoint-md` : symbole seul, navigation masquée, recherche en icône.
- `BottomTabBar` : sous `breakpoint-md` seulement, fixée en bas, au-dessus de la zone de sécurité (`pb-safe-bottom`). Sa bordure est comprise dans `tabbar-height`. La page lui laisse la place avec `pb-tabbar` (`globals.css`).
- `SearchField` : formulaire `role="search"`. Sous `breakpoint-md`, une icône ouvre un champ plein écran (Dialog). La touche `/` donne le focus au champ, ou ouvre le champ plein écran sur mobile, sauf pendant une saisie (`shouldFocusSearch`, fonction pure testée en Node : champs texte, `contenteditable`, rôles `textbox` / `combobox` / `searchbox`, composition IME, touches de modification). Une requête vide n'est pas envoyée. L'app envoie vers `/discover?q=…` (DISC-01).
- `Footer` : liens légaux (`/legal/notice`, `/legal/privacy`, `/legal/terms`, `/sources`) à **toutes** les largeurs. LEG-05 permet le menu du compte sur mobile, le pied de page suffit et reste accessible sans compte.
- Dans l'app (`src/features/navigation/`) : `AppTopBar` et `AppBottomTabBar` (client, page active d'après `usePathname`), `SiteFooter` (serveur). Les trois sont dans `app/layout.tsx`, donc sur toutes les pages, page 404 comprise.
- Un composant de `packages/ui` qui utilise un hook d'état (`useState`, `useEffect`, `useRef`…) porte `'use client'`. Sans la directive, importer `@torii/ui` depuis un Server Component casse le build (cas de `CoverImage`, corrigé par T-207).
- Tant que les pages liées n'existent pas, le préchargement de `next/link` reçoit des 404 dont le routeur ne lit pas le corps : Chromium garde ces requêtes ouvertes et `networkidle` n'arrive jamais. Les tests Playwright attendent un signal de l'app (`window.next`), pas `networkidle`.

**Fiche anime** (T-309, `/anime/[id]`) :
- Le layout de la route lit `GET /anime/:id` par le client serveur (D-53) : œuvre inconnue, exclue ou identifiant invalide → 404 dédiée (`app/anime/not-found.tsx`), œuvre fusionnée → `308` vers `/anime/{mergedInto}`. La page relit la même réponse (fetch mémorisé) et rend `AnimeDetailsView` (`src/features/catalog/`) : en-tête et champs du socle au rendu serveur, puis îlot d'enrichissement (`useAnimeEnrichment`, TanStack Query par `/api`). Une œuvre retirée garde sa fiche, avec le badge « Retirée du catalogue ».
- `WorkHeader` : bande de fond qui déborde des marges de page (utilitaire `mx-bleed`), bannière TMDB affichée telle quelle, sinon couverture floutée, sinon bande unie, sous le voile `overlay`. La couverture chevauche la bande, les titres sont sur le fond de la page (lisibles dans les deux thèmes). La couverture a `priority` (`loading="eager"`, `fetchpriority="high"`) : c'est l'image du LCP.
- Champs du socle : `animeFacts` omet tout champ absent, liste vide ou valeur `unknown` (CAT-01 CA1). Une année sans saison est affichée seule, une saison sans année est omise.
- Relations : `animeRelations` met d'abord les relations typées de l'enrichissement (avec le résumé du socle quand l'œuvre y est), puis les relations du socle qu'il ne cite pas, sans type. Lien vers `/anime/{id}` ou `/manga/{mangadexId}`, texte seul hors catalogue (CAT-04 CA2).
- « Où regarder » : pays lu par `useCountry` seulement (T-406 y branchera la préférence). Avant T-406, pays pré-sélectionné si la langue du navigateur porte une région (`fr-FR` → FR), sinon le sélecteur attend un choix. Le pays reste visible au-dessus des plateformes. Bloc absent si TMDB est en panne ou si l'appel échoue (7.3).
- Crédits (`AttributionNote`) : catalogue (anime-offline-database et manami-project) toujours, puis MyAnimeList via Tenrai et TMDB selon les `attributions` de l'enrichissement. JustWatch est crédité dans « Où regarder ».
- Tests de bout en bout contre une fausse API (`apps/web/e2e/fake-api/`, fixtures `e2e/fixtures/catalog.json` validées par Zod au démarrage, 150 ms par réponse). La vraie API arrive avec T-513. LCP mesuré en profil mobile (Pixel 7, 150 ms de RTT, 1,6 Mbit/s, CPU × 4). La mesure sur la recette avec le vrai catalogue est celle de T-906.

**Fiche manga** (T-310, `/manga/[mangadexId]`) :
- Le layout lit `GET /manga/:mangadexId` par le client serveur (`getMangaDetails`, D-53). Œuvre inconnue, exclue, `erotica` ou identifiant invalide → 404 dédiée. MangaDex indisponible (`503`) → état d'erreur. La 404 et l'état d'erreur sont communs aux deux fiches (`WorkNotFound`, `WorkError` dans `src/features/catalog/`, textes `work.*`).
- Page entièrement rendue sur le serveur (`MangaDetailsView`), sans îlot d'enrichissement. Couverture 512 px par la route relais (`largeImageUrl`, sinon `imageUrl`).
- Champs : `mangaFacts` (statut, démographie, année, chapitres d'une œuvre terminée, auteurs, artistes, note) omet tout champ absent. La note est la note bayésienne, libellée « Note MangaDex ». Auteurs et artistes : lignes de noms (3 puis « +N », seuil `names`), chacun lié à `/authors/{id}` (CAT-05, page de T-321).
- Résumé : `mangaDescription` prend la langue de l'interface, sinon l'autre langue de l'interface avec la mention de la langue (LANG-03). Aucune des deux : pas de bloc. Le texte de MangaDex est affiché tel quel (retours à la ligne gardés).
- « Où lire » : `OfficialLinks` (`packages/ui`), nom traduit selon la clé (`engtl`, `raw`, `amz`, `ebj`, `cdj`, `bw`, « Lien officiel » pour une clé d'`officialLinks`) et domaine sous chaque lien, ouvert dans un nouvel onglet sans référent. Sans lien : « Aucun lien officiel connu. ».
- Crédit `AttributionNote` : « Données : MangaDex », toujours (CAT-08).
- Préférence `erotica` : pas encore envoyée (T-406), comme la fiche anime. Œuvres liées : T-317.

**Page Découvrir** (T-311, `/discover`, maquettes `Decouvrir.dc.html` et `DecouvrirMobile.dc.html`) :
- L'état de la recherche est dans l'URL seulement (`src/features/discover/discover-params.ts`, DISC-02 CA2) : chaque paramètre est lu à part, une valeur que l'API refuserait (URL retouchée à la main) est ignorée, jamais une page d'erreur. URL canonique : valeurs par défaut omises, ordre fixe, `genres` et `exclude` répétés. Les filtres de l'autre type sont retirés : `format`, `season` et `studio` avec `type=manga`, `demographic` avec `type=anime` (4.3). `sort=relevance` sans `q` est ignoré.
- La page (Server Component) lit la recherche (`searchCatalog`, jamais mise en cache par Next : une réponse dégradée est `no-store`) et les groupes de tags des menus (`getTagGroups`, 300 s) en parallèle. Avec « Tout », les menus lisent la liste du socle (clés alignées sur MangaDex, T-313), avec « Manga » celle de MangaDex. `GET /tags` en échec : menus avec le seul message « liste indisponible », chips au tag brut. API de recherche en échec : `error.tsx` (`WorkError`).
- Chaque changement de filtre navigue vers la nouvelle URL (`router.push` dans une transition, résultats atténués pendant le chargement). Recherche par titre à la validation du champ (Entrée), sans saisie à la volée.
- `FilterBar` (`packages/ui`) : à partir de `breakpoint-md`, menus en ligne (« Anime seulement » et « Manga seulement » séparent les filtres propres à un type quand le type est « Tout »), tri à droite. En dessous, un bouton « Filtres (N) » ouvre les menus dans une feuille, à côté du tri. Filtres actifs en chips retirables, « Réinitialiser » garde la requête, le type et le tri. « Copier le lien » copie l'URL de la page.
- Menus de tags (`FilterTagPicker`) : liste avec recherche intégrée (cmdk), section « Genres » (catégorie `genre`) puis « Autres tags », dans l'ordre de `GET /tags`, libellé de la langue de l'interface, clé du groupe sans libellé. 10 tags au plus par menu (4.3). Un groupe `excludeOnly` n'apparaît que dans « Exclure ». Statut : `finished`, `ongoing`, `upcoming` (`unknown` n'est pas proposé). Année et studio : champ libre appliqué par un bouton, année entre 1900 et 2100.
- Deux sections, Anime et Manga, chacune avec sa première page rendue par le serveur et son « Voir plus » (`useSearchMore` : pages suivantes du même type lues par le navigateur via `/api`, ajoutées à la suite, rien n'est lu avant le premier clic). Carte : `WorkCard` (titre de LANG-02), métadonnées connues séparées par une virgule : format, épisodes (sauf film) et année pour l'anime, chapitres et année pour le manga (le résumé manga de 4.3 ne porte ni statut ni démographie, que la maquette montre). Bloc manga `SOURCE_UNAVAILABLE` : message dans la section Manga seulement. Section vide : « Aucun anime / manga ne correspond ». Crédit « Données manga : MangaDex » sous la section Manga.
- Aucun résultat dans les deux blocs : `EmptyState` « Aucun résultat » (DISC-01 CA2), avec « Réinitialiser les filtres » quand un filtre est actif.
- Hors ligne (UI-11 CA2) : la page suit `navigator.onLine` (`useOnline`, `src/features/network/`). Sans réseau, les résultats laissent place à `OfflineState` et un changement de filtre ne navigue pas (une navigation sans réseau finirait sur la page d'erreur du navigateur).
- Préférence `erotica` : pas encore envoyée (T-406), ni à la recherche ni à `GET /tags`.
- **Liens de Découvrir** (T-312, UI-03) : sous le titre des quatre pages, au même endroit, `SectionNav` mène à Recherche (`/discover`), Saisons (saison en cours), Classements (`/discover/rankings/anime`) et Populaire (`/discover/popular`). « Découvrir » reste l'entrée active des barres du haut et du bas. Les filtres d'une page ne sont pas transmis aux autres. **Écart avec les maquettes** `Decouvrir*.dc.html`, qui n'ont pas cette barre : canevas à mettre à jour. Le titre et la barre viennent du `layout.tsx` de chaque page (`DiscoverSection`) : ils restent en place pendant le chargement, une erreur ou hors ligne. La recherche est dans le groupe de routes `(search)`, pour que son `loading.tsx` ne couvre pas les autres pages.
- **Saisons** (T-312, DISC-03) : une section par format (Séries TV, Films, ONA, OVA, Spéciaux, puis « Format inconnu »), chacune repliée à 24 œuvres avec « Voir plus » (UI-12, `LIST_LIMITS.seasonWorks`). Liens vers la saison précédente, la suivante et, ailleurs, la saison en cours. Une URL qui n'est pas une saison redirige (`307`) vers la saison en cours.
- **Classements** (T-312) : choix Anime / Manga par deux liens (deux pages). Anime (DISC-04) : filtres format et année dans l'URL seulement (`ranking-params.ts`), valeur invalide ignorée. Rang sur la couverture, score à 2 décimales dans les métadonnées, « Voir plus » (`useMorePages`, partagé avec la recherche). La source du classement est écrite au-dessus des œuvres (DISC-05 CA1).
- **Populaire** (T-312, DISC-06) : sections Anime et Manga lues à part, chacune avec sa source. Une source en panne : message dans sa section seulement, les deux en panne : `error.tsx`.
- Fiches (CAT-06) : les tags sont des liens, un badge par groupe avec le libellé du groupe (`tag-links.ts`), vers `/discover?type=<type de la fiche>&genres=<clé du groupe>`. Sans la liste des tags, tag brut et lien sur le tag brut.

**Pages studio et auteur** (T-321, CAT-05) :
- `/studios/[slug]` lit `GET /studios/:slug`, `/authors/[mangadexId]` lit `GET /manga/authors/:mangadexAuthorId`. Liens par `studioHref` (`encodeURIComponent` du nom normalisé, 4.3) et `authorHref`. Les studios de la fiche anime sont des liens, pas les producteurs.
- Vue commune (`creator-works-view.tsx`) : nom en titre, tri dans l'URL seulement (`?sort=`, année par défaut, score pour un studio, note MangaDex pour un auteur), grille de cartes et « Voir plus ». La carte d'un auteur indique son rôle. Crédit « Données manga : MangaDex » sur la page auteur. Pas de maquette : la mise en page reprend celle de Découvrir.
- États (UI-11) : chargement (squelette), vide (« Aucune œuvre à afficher »), erreur (`WorkError`, MangaDex en panne compris), hors ligne (`OfflineGate`). Studio ou auteur inconnu : 404 dédiée, statut réel décidé par le layout.
- Préférence `erotica` : pas encore envoyée (T-406).

**Listes longues** (T-316, UI-12) :
- `collapseItems` (pur, testé en Node) coupe une liste à son seuil. Une liste qui ne dépasse son seuil que d'un élément s'affiche en entier, jamais « Voir plus (1) ».
- `useShowMore(items, limit)` garde l'état déplié, local et non mémorisé (liste repliée à chaque visite), et donne l'`id` de la liste. `ShowMoreButton` bascule « Voir plus (N) » / « Voir moins » avec `aria-expanded` et `aria-controls`, le focus reste sur le bouton. Variante `block` sous une liste, variante `inline` après une ligne de noms (« +N », suivi d'un texte masqué « voir tout » pour que le nom accessible contienne le texte visible).
- `RelationList` et `CharacterList` (un bouton par groupe) prennent `limit` et `showMoreLabels`. Sans eux, toute la liste.
- Seuils de l'app dans `apps/web/src/features/catalog/list-limits.ts` : 12 tags, 6 personnes par groupe, 6 œuvres liées, 3 noms de studios ou de producteurs. Libellés sous `showMore.*`. La fiche manga (T-310) et les pages suivantes les réutilisent.

**Composants métier** (`packages/ui/src/domain`) — ★ = déjà dans le design system :
| Composant | Rôle | Exigences |
|---|---|---|
| ★ Button | principal, secondaire, discret, danger | — |
| ★ StatusBadge | pastille + libellé, 6 statuts ; pour « en revisionnage / en relecture », l'icône `repeat` **remplace** la pastille, le libellé reste (D-19) | UI-02, LIST-02 |
| ★ SyncIndicator | `synced` / `pending` / `offline` / `error` | SYNC-02 CA2 |
| ★ WorkCard | couverture, titres, statut, progression, +1 | UI-05, LANG-02 |
| ★ WorkRow | ligne compacte | UI-08 |
| ★ TopBar, ★ BottomTabBar | navigation | UI-03, UI-04 |
| WorkTitle | titre principal + titre par défaut (LANG-02) | LANG-02 |
| CoverImage | ratio 2:3, repli neutre | CAT-03 CA2 |
| WorkGrid | grille auto-fill `cover-min-sm` sous `breakpoint-md`, `cover-min` au-dessus (T-311) | UI-05 |
| EntryEditor | statut, progression, note, dates, rewatch, favori, commentaire | LIST-*, UI-07 |
| EntryPanel / EntrySheet | panneau desktop / feuille mobile | UI-07 |
| ScoreInput, ProgressInput, DateField, StatusSelect | champs d'édition | LIST-03…05 |
| WorkHeader | bannière TMDB ou fond flouté + voile (T-309) | UI-09 |
| WhereToWatch, OfficialLinks | disponibilités + attribution JustWatch (T-309) ; liens officiels avec leur domaine (T-310) | DISPO-* |
| RelationList, CharacterList | relations, personnages/staff (T-309) | CAT-04, CAT-07 |
| AttributionNote | crédit de la source (T-309) | CAT-08 |
| ShowMoreButton | « Voir plus » / « Voir moins » des listes longues (T-316) | UI-12 |
| FilterBar, SearchField | filtres de Découvrir : type, menus à choix unique, de tags avec recherche ou libres, chips (T-311) ; recherche (`/`) | DISC-02, UI-04 |
| RecommendationCard | WorkCard + raison | RECO-03 |
| StatTile, ActivityChart, GenreChart | mini-stats et graphiques | STAT-* |
| ImportWizard, ImportReport | assistant et rapport | IO-01…03 |
| GuestWarning | avertissement + export | ACC-02 |
| CountrySelect, ThemeToggle, DensityToggle | préférences | PREF-* |
| EmptyState, ErrorState, OfflineState, ScreenSkeletons | états obligatoires | UI-11 |
| LogoutDialog | déconnexion bloquante et échec | SYNC-07 |
| Footer | liens légaux | LEG-05 |

`packages/ui` ne connaît ni Dexie ni l'API ; les **conteneurs** (Dexie, API) sont dans `apps/web/src/features/<domain>/`.

### 7.3 États obligatoires par écran (UI-11)
| Écran | Chargement | Vide | Erreur | Hors ligne |
|---|---|---|---|---|
| Accueil | squelettes de rangées | onboarding à la place des sections perso | rangée en erreur masquée | sections perso depuis Dexie ; sections publiques → OfflineState |
| Découvrir / saisons / classements | grille squelette | « aucun résultat » + réinitialiser | ErrorState + réessayer | OfflineState |
| Fiche | en-tête + blocs squelettes ; enrichissement ensuite | — (champs absents omis) | 404 dédiée ; bloc d'enrichissement absent si source en panne | page visitée : cache du navigateur ; sinon OfflineState ; bloc « ma liste » utilisable |
| Ma liste | squelette court | invitation : découvrir, importer, onboarding | erreur Dexie → ErrorState + export | fonctionne |
| Panneau d'édition | — | — | rejet serveur → toast + valeur restaurée | fonctionne |
| Stats | squelettes de tuiles | « pas encore de données » | ErrorState | fonctionne |
| Import | progression | « rien à importer » | fichier invalide ; source en panne → pause + reprise | pause, reprise au retour du réseau |
| Réglages | — | — | toast | préférences OK ; suppression de compte désactivée |
| Connexion terminée | « synchronisation de vos données… » | — | push en erreur → réessayer | message + réessayer |

Chaque état a sa **story Storybook** (NFR-MAINT-06).

Composants (T-208, `packages/ui/src/components/<Nom>/`) :
- `EmptyState`, `ErrorState`, `OfflineState` reposent sur `StateMessage` : icône, titre (niveau `h2` par défaut, `headingLevel` sinon), texte et `action` (un ou plusieurs boutons ou liens). Taille `page` (centré dans l'écran) ou `inline` (dans une section, une rangée de l'accueil).
- Rôles : la section est nommée par son titre. `ErrorState` est une alerte (`role="alert"`, icône `danger`), `OfflineState` une région `status` (annoncée sans interrompre), `EmptyState` une simple région. Icônes Lucide : `inbox` par défaut pour le vide (l'appelant peut la changer), `triangle-alert`, `wifi-off`.
- `ScreenSkeleton` : variantes `grid` (Découvrir, saisons, classements), `row` (rangée de l'accueil), `rows` (Ma liste), `tiles` (Stats), `detail` (fiche). Les blocs sont masqués aux lecteurs d'écran, la région `status` ne contient que le libellé traduit (« Chargement… », masqué visuellement).
- Textes génériques dans `messages/*.json` (`states.*` : chargement, réessayer, erreur, hors ligne, vide). Chaque écran donne ses textes propres (« Aucun résultat », « Liste vide »…). Formulations neutres, sans tutoiement (design system).

### 7.4 Tailwind CSS, shadcn/ui et tokens
- **Tailwind CSS 4.3** (`@theme`), **shadcn/ui** dans `packages/ui` (icônes Lucide, `cssVariables: true`).
- **Tokens** : `packages/ui/tokens/tokens.json`, **copie exacte** de `project/tokens.json` du design system ; `pnpm tokens` génère `packages/ui/src/styles/tokens.css` (jamais édité à la main) :
  ```css
  :root, [data-theme="dark"] { --bg: #0f0f11; --surface-1: #17171a; --brand: #d63a1f; /* … thème sombre = défaut */ }
  [data-theme="light"] { --bg: #fafafa; --surface-1: #ffffff; /* … */ }
  :root { --space-1: 4px; /* … */ --radius-md: 6px; --topbar-height: 56px; --panel-width: clamp(380px, 33vw, 520px); }
  ```
  Les alias (`{status-current}`, `{brand-text}`) sont résolus par le script.
- **Pas de collision de noms** (D-27) : la couleur d'accent du design system s'appelle `brand` ; la variable `--accent` reste celle de shadcn (fond de survol). Le script de génération **échoue** si un token du design system porte le nom d'une variable shadcn autre que celles de la table ci-dessous (`--border`, `--ring`… sont alors mappées explicitement).
- **Correspondance shadcn → tokens** :
  | shadcn | token |
  |---|---|
  | `--background` / `--foreground` | `--bg` / `--text` |
  | `--card` / `--card-foreground` | `--surface-1` / `--text` |
  | `--popover` / `--popover-foreground` | `--surface-3` / `--text` |
  | `--primary` / `--primary-foreground` | `--brand` / `--on-brand` |
  | `--secondary`, `--muted`, `--accent` (shadcn) | `--surface-2` |
  | `--accent-foreground`, `--secondary-foreground` | `--text` |
  | `--muted-foreground` | `--text-muted` |
  | `--destructive` | `--danger` |
  | `--border` / `--input` | `--border` / `--border-strong` |
  | `--ring` | `--focus-ring` |
  | `--radius` | `--radius-lg` |
- `@theme` expose aussi `--color-brand`, `--color-brand-hover`, `--color-brand-text`, `--color-brand-soft`, `--color-on-brand`, `--color-status-*`, `--spacing-*`, `--radius-*`, `--shadow-popover`, `--breakpoint-md: 768px`.
- **Interdit** : couleurs et arrondis par défaut de Tailwind/shadcn (`bg-zinc-900`, `rounded-xl`…) et valeurs arbitraires → règle de lint + liste blanche.
  - Mise en œuvre (T-201) : `tokens.css` vide les espaces `--color-*` et `--radius-*` de Tailwind, les classes par défaut n'existent donc plus. ESLint (`eslint-plugin-better-tailwindcss`, `packages/config/eslint.js`) lit `packages/ui/src/styles/globals.css` et rejette les classes inconnues (`no-unknown-classes`) et les valeurs arbitraires (`no-restricted-classes`), dans `apps/web/src` et `packages/ui/src`, stories et tests compris.
  - Les **variantes** arbitraires restent permises (`data-[state=open]:`, `[&_svg]:`), shadcn en a besoin.
  - Liste blanche `ALLOWED_ARBITRARY_VALUES` : les références aux tokens de mise en page, qui n'ont pas d'utilitaire (`w-(--panel-width)`, `h-(--topbar-height)`…). Un test vérifie que chaque entrée est un token de `layout`.
- **Code de génération** : `packages/ui/scripts/tokens/` (exécuté par Node, hors du paquet publié). Thème sombre sur `:root` et `[data-theme="dark"]`, clair sur `[data-theme="light"]`. Les variables shadcn sont redéclarées sur `:root, [data-theme]` : `var()` se résout là où la variable est déclarée, un sous-arbre clair doit donc relire ses propres tokens. Les tokens dont le nom existe aussi dans le thème Tailwind (`radius-*`, `breakpoint-md`) y reçoivent leur valeur littérale, sans auto-référence.
- **Contrastes (NFR-A11Y-02)** : paires texte / fond déclarées dans `packages/ui/scripts/tokens/contrast.ts`, vérifiées à 4,5:1 dans les deux thèmes. `text`, `text-muted`, `text-subtle`, `brand-text`, `danger` sur `bg` et `surface-1` (règle du README du design system). `text` et `text-muted` sur `surface-2` et `surface-3`. `on-brand` sur `brand` et `brand-hover`. Les couleurs de statut sont des pastilles à côté d'un libellé en `text` (3:1 suffit, non contrôlé ici). Écarts connus, hors paires : `text-subtle` sur `surface-2` en clair (4,32:1) et sur `surface-3` en sombre (4,46:1). Un composant qui en aurait besoin ajoute d'abord la paire et corrige le token dans le design system.
- Typographie : utilitaires générés depuis les styles du design system (`text-display`, `text-h1`, `text-body-strong`, `text-small`, `text-caption`…).

### 7.5 Storybook
- Dans `packages/ui` : **Storybook 11.0** (React + Vite), addons **a11y** et **themes** (`data-theme` dark/light), viewport mobile 360 px par défaut.
- Une story par état (`Default`, `Loading`, `Empty`, `Error`, `Offline`, variantes) ; `*.stories.tsx` à côté de chaque composant.
- CI : tests des stories via **`@storybook/addon-vitest`** (rendu + `play`) et **axe** sur chaque story ; échec sur violation (NFR-A11Y-04, NFR-MAINT-06). Compatibilité Storybook 11.0 ↔ Vitest 5 vérifiée par V-10 (rendu, `play`, échec sur violation axe avec `parameters.a11y.test: 'error'`). Docgen : `react-docgen` par défaut (indépendant de la version de TypeScript).
- Mise en œuvre (T-202) :
  - `packages/ui/.storybook/` : styles du design system (`globals.css`, Tailwind via `@tailwindcss/vite`), thème par `withThemeByDataAttribute` sur `<html>` (sombre par défaut, une story passe en clair avec `globals: { theme: 'light' }`), viewport `mobile360` par défaut, `parameters.a11y.test: 'error'`.
  - `vitest.config.ts` à deux projets : `unit` (Node, `pnpm test`) et `storybook` (Chromium, `pnpm test-storybook`, rapport `test-results/vitest-storybook.json`). La configuration partagée est reprise sans `include` ni `reporters`, que `mergeConfig` concatènerait.
  - Playwright à la même version que `apps/web`, pour réutiliser le même Chromium en CI.
  - CI (`checks.yml`) : `pnpm build-storybook`, puis `pnpm test-storybook` avant la traçabilité. Le Storybook statique est publié en artefact `storybook`.
  - `[NFR-MAINT-06] every component has stories` (`packages/ui/scripts/stories/`) : chaque `.tsx` de `packages/ui/src`, hors stories et tests, a un `<Nom>.stories.tsx` à côté.
  - Première story : `Design system/Tokens` (`TokenPalette`), couleurs et échelle typographique dans les deux thèmes.

### 7.6 Images, polices, observabilité
- `<img>` natifs (pas d'optimisation Next.js, ADR-018), `loading="lazy"`, `decoding="async"`, `referrerpolicy="no-referrer"`.
- **Couvertures MangaDex** (D-45, ADR-018 amendé par V-07) : route relais `app/img/md/[sig]/[mangaId]/[file]/route.ts` (`/img/md/{sig}/{mangaId}/{fileName}.{256|512}.jpg`), hors du matcher `/api/*` de `proxy.ts`.
  - Elle vérifie la forme du chemin (deux UUID en minuscules, une extension `jpg|jpeg|png|gif|webp`, une taille de 256 ou 512) et la signature HMAC (`IMAGE_PROXY_SECRET`), sinon 404 en `no-store`.
  - **Signature** (T-107) : base64url des 16 premiers octets de HMAC-SHA256(`IMAGE_PROXY_SECRET`, `{mangaId}/{fileName}`), soit 22 caractères. `signCoverPath` (API, T-305) et `verifyCoverSignature` (route) sont dans `packages/shared`.
  - Elle appelle `https://uploads.mangadex.org/covers/…` avec le seul `User-Agent` de `MANGADEX_USER_AGENT`.
  - Elle renvoie `502` en `no-store` si la réponse n'est pas 200, n'est pas en `image/*` (SVG refusé, il peut porter du script), dépasse 2 Mo (lecture bornée, même sans `Content-Length`), est en `private`/`no-store` (image de remplacement de MangaDex) ou si l'appel échoue (délai de 10 s, redirection refusée) ; sinon `CDN-Cache-Control: public, max-age=31536000` et `Cache-Control: public, max-age=2592000`.
  - 256 px pour les cartes et les listes, 512 px pour la fiche.
- CSP `img-src` : `'self' data:` (couvertures MangaDex comprises) + `image.tmdb.org` + les **9 CDN du socle** relevés par V-01 (release `2026-47`, toutes les images en `https`) : `cdn.myanimelist.net`, `cdn.anime-planet.com`, `cdn.anisearch.com`, `media.kitsu.app`, `s4.anilist.co`, `cdn.animenewsnetwork.com`, `cdn.anidb.net`, `simkl.in`, `u.livechart.me`.
- **Images par défaut du socle** : le socle n'a jamais de `picture` vide et utilise une image par défaut. Le front remplace ces URL connues par notre propre visuel « sans image » (design system) : `https://raw.githubusercontent.com/cedya77/anime-offline-database/main/pics/no_pic.png` et `…/no_pic_thumbnail.png`, `https://cdn.anime-planet.com/images/anime/default/default-anime-fall.png`, `https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/default.jpg`. `raw.githubusercontent.com` n'est donc **pas** dans la CSP. Une image d'un domaine absent de la CSP est bloquée et tombe sur le même visuel (`onerror`) ; l'import compte les domaines d'images inconnus (6.5).
- Inter via `next/font` (téléchargée au build, auto-hébergée) — aucun appel à Google au runtime (NFR-RGPD-09).
- **Sentry Next.js** (`@sentry/nextjs`, `instrumentation-client.ts`, D-43, configuration commentée : V-05 § 3). Aucun stockage local, aucun identifiant persistant (vérifié, V-05 § 4.1, § 6) :
  - **`dataCollection`** (remplace `sendDefaultPii`, supprimé en v11 ; sans lui, le SDK collecte tout, IP comprise) : `userInfo: false` (pas de déduction de l'IP), `cookies: false`, `httpHeaders: false`, `httpBodies: []`, `urlQueryParams: false`, `stackFrameVariables: false`, `frameContextLines: 0` ;
  - **intégrations retirées** : `BrowserTracing` (ajoutée par défaut par `@sentry/nextjs` ; pas de traces navigateur au MVP), `BrowserSession` (sessions de release health : une requête par page vue ; réactivables sans bandeau, car sans identifiant persistant), `CultureContext` (locale, fuseau), `ConversationId` ; **pas de Replay**, pas de Feedback, pas de `tracesSampleRate` ; `sendClientReports: false` ;
  - **`beforeBreadcrumb`** : supprime les breadcrumbs `console` et `ui.*` ; pour `fetch`/`xhr`, ne garde que la méthode, le statut et le gabarit de l'URL ; navigation en gabarits ;
  - **`beforeSend`** : `request` réduit au gabarit de la route ; `user` et `extra` supprimés ; URL, adresses e-mail et IP masquées dans les messages d'erreur ; pas de `beforeSendTransaction` (ignoré en 11.23, D-48) ;
  - **pas de tunnel** au MVP (le tunnel géré transmet l'IP et le user agent du visiteur, V-05 § 8) : CSP `connect-src 'self' https://<org>.ingest.de.sentry.io` (hôte tiré du DSN au build) ;
  - **pas de propagation de trace** (`tracePropagationTargets: []`, serveur et navigateur) : sans cela, le SDK serveur ajoute `sentry-trace` et `baggage` (id de l'organisation, clé publique, release, environnement) à **toute** requête sortante, celle de la route relais vers MangaDex comprise (D-45). Relevé le 06/12/2026 sur la recette, corrigé par `fix/T-110-sentry-propagation` ;
  - **en-tête `Server-Timing` des pages** : le SDK serveur y écrit `sentry-trace` et `baggage` de la requête, pour un navigateur qui continuerait la trace. Aucune option ne le coupe en 11.23 (`addServerTimingTraceHeader`, appelé par `init`). Il est accepté : identifiant de trace aléatoire par requête, rien de personnel ni de stocké sur le terminal, et ni span ni transaction envoyés (pas de `tracesSampleRate`) ;
  - réglages côté Sentry (IP, géolocalisation, IA) : 8.5.
  - **Mise en œuvre (T-110)** : `src/instrumentation-client.ts` (navigateur) et `src/instrumentation.ts` (serveur Node, `onRequestError`), options et nettoyage dans `src/sentry/`, fonctions de masquage communes avec l'API dans `packages/shared/src/scrub.ts`. Sans DSN de la région UE (dev, CI, aperçus sans DSN), Sentry reste éteint. `environment` du navigateur = `APP_ENV` au build (`NEXT_PUBLIC_APP_ENV`, posé par `next.config.ts`).
  - **Build** (`withSentryConfig` de `@sentry/nextjs/config`, URL `https://de.sentry.io/`) : les source maps du client sont envoyées quand `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` et `SENTRY_PROJECT` sont posées, puis supprimées de la sortie (`deleteSourcemapsAfterUpload`). Elles ne sont jamais servies. Télémétrie du plugin coupée. Les options d'instrumentation webpack sont sans effet sous Turbopack et ne sont pas posées. **`tunnelRoute: false` est obligatoire** malgré son avertissement d'obsolescence : sans lui, `vercel build` génère une route `/sentry-tunnel` qui relaie des envois vers Sentry (constaté au premier déploiement de recette, 06/12/2026). Le jeton d'envoi vient d'un secret GitHub (9.1).
  - La CSP `connect-src` vers le domaine d'ingestion est posée avec les autres en-têtes de sécurité (T-112).
  - **Test** : `apps/web/e2e/sentry.e2e.ts` (Playwright) construit l'app avec un DSN UE factice et intercepte les envois. Il vérifie qu'une erreur ne laisse rien dans le stockage du navigateur et que seul un événement part, sans donnée personnelle. Procédure de contrôle sur la recette : `docs/operations/sentry.md`.

### 7.7 Formulaires
react-hook-form + `zodResolver` avec les **mêmes schémas** que la revalidation serveur ; messages traduits via les codes d'erreur.
