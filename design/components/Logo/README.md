# Logo

Le logo Torii : un disque vermillon (`brand`) dans lequel est découpé un torii au toit relevé, et le mot « Torii » en Inter 600.

- **Variantes** : `lockup` (symbole + mot, barre du haut desktop, pages légales, écrans d'accueil), `mark` (symbole seul : barre du haut mobile, favicon, avatar par défaut, petits espaces), `icon` (symbole dans un carré arrondi, fond `#19191c` ou `#fafaf9` : icône d'app, favicon, réseaux).
- **Construction** : le torii est une **découpe transparente** (masque SVG), pas un dessin de la couleur du fond ; le symbole fonctionne donc sur toutes les surfaces. Le disque est toujours `brand` (`#d63a1f`), dans les deux thèmes.
- **Tailles** : symbole ≥ 16 px ; dans le lockup, symbole = 1,5 × la taille du texte, écart `space-2` à `space-3`. Zone de protection autour : au moins un quart du diamètre du disque.
- **Mot** : Inter 600, `letter-spacing` légèrement négatif (-0,01 à -0,02 em), couleur `text` (jamais `brand`).
- **À ne pas faire** : recolorer le disque, mettre le torii en couleur pleine sur le disque, ajouter une ombre ou un contour, déformer, placer le symbole sur une photo sans voile `overlay`.
- **Fichiers** (groupe d'assets Logos ; à copier dans `apps/web/public/` et `design/logo/`) : `torii-mark.svg`, `torii-icon-dark.svg` (aussi `favicon.svg`), `torii-icon-light.svg`, `torii-logo-dark-bg.svg`, `torii-logo-light-bg.svg`. Dans l'app, le composant rend le symbole en SVG inline et le mot en texte HTML (Inter auto-hébergée) ; les fichiers avec le mot en texte SVG servent hors de l'app, après conversion du texte en tracés.
- À fournir par l'appelant : la variante, la taille, un libellé accessible (`aria-label="Torii"`, ou masqué si le mot est déjà affiché à côté).
