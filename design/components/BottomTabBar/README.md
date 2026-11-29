# BottomTabBar

Barre d'onglets en bas de l'écran, sur mobile uniquement (sous `breakpoint-md`) : la navigation principale à portée de pouce.

- Quatre onglets, comme la TopBar desktop : Accueil, Découvrir, Ma liste, Stats. Icône Lucide 22 px + libellé `overline`-like 11 px.
- Hauteur `tabbar-height` (+ zone de sécurité `env(safe-area-inset-bottom)`), fond `surface-1`, bordure haute `border`.
- Onglet actif : icône et libellé en `brand-text` ; inactifs en `text-muted`.
- Cibles tactiles ≥ 40 px (chaque onglet occupe un quart de la largeur).
- À fournir par l'appelant : l'onglet actif.
