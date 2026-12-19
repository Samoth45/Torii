# Maquettes des écrans

Copie des écrans du canevas « Torii — Maquettes » (artifact claude.ai privé, slug
`0006c664-57e1-4d56-bb1d-3f51306ee5c3`, version `1797689308-e9f9`), exportée le 18/12/2026, Découvrir ajouté le 19/12/2026.
Validées le 28/11/2026 (`specs/design.md`). Ce dossier est la copie de référence dans le dépôt.

| Fichier | Écran | Tâches |
|---|---|---|
| `Main.dc.html` | Accueil, desktop (1440 px) | tableau de bord (UI-06) |
| `AccueilMobile.dc.html` | Accueil, mobile (390 px) | tableau de bord (UI-06) |
| `Fiche.dc.html` | Fiche d'une œuvre, desktop (1440 px) | T-309, T-310, T-320 |
| `Liste.dc.html` | Ma liste et panneau d'édition, desktop (1440 px) | M4 (UI-07, UI-08) |
| `ListeMobile.dc.html` | Ma liste et feuille d'édition, mobile (390 px) | M4 (UI-07) |
| `Stats.dc.html` | Stats, desktop (1440 px) | M8 |
| `Decouvrir.dc.html` | Découvrir, desktop (1440 px) | T-311 |
| `DecouvrirMobile.dc.html` | Découvrir, mobile (390 px) | T-311 |
| `canvas.json` | index du canevas (titres et tailles des écrans) | — |

## Comment les lire

- Chaque fichier est un écran au format du canevas (« Design Component ») : du HTML avec des styles en
  ligne, et un script `renderVals()` qui fournit les données d'exemple des listes (`<sc-for>`). Il ne
  s'ouvre pas tel quel dans un navigateur (il lui manque `support.js` du canevas) : il se lit comme du code.
- Les couleurs sont écrites en valeurs (`#17171a`, `#d63a1f`) : ce sont celles du thème sombre des
  tokens (`design/tokens.json`). Dans le code, on utilise toujours les tokens (`bg-surface-1`,
  `bg-brand`…), jamais ces valeurs.
- Les maquettes fixent la **mise en page**, la hiérarchie et le contenu de chaque écran. Les règles
  du design system (`design/README.md`) et les specs (`specs/tech/07-frontend.md`) priment en cas
  d'écart (textes, accessibilité, états) : un écart se signale et se tranche, il ne se devine pas.
- Les données sont des exemples (titres, nombres) et les crochets (`[Plateforme]`) des emplacements.
- Écrans sans maquette (saisons, classements, réglages, import…) : suivre la plus proche et le design
  system.

Pour changer une maquette : modifier d'abord le canevas, puis recopier ici le fichier changé.
