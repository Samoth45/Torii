# WorkRow

Ligne compacte d'une entrée de liste, pour la densité « compacte » de « Ma liste » (au choix dans les réglages).

- Colonnes : miniature (32 px, `cover-ratio`), titres (principal + défaut, une ligne chacun avec ellipse), statut (pastille + libellé), note, progression avec bouton **+1** discret (bordure `border-strong`, `brand-text` au survol).
- Ligne survolée : `surface-2`. Ligne **ouverte dans le panneau latéral** : `brand-soft`.
- Conteneur : `surface-1`, bordure `border`, `radius-lg`, séparateurs `border` entre les lignes ; en-tête en `caption` / `text-subtle`, triable.
- Total inconnu (manga en cours de parution) : « ch. 214 / ? ».
- Mobile : la ligne garde miniature, titres et progression ; statut et note passent sous le titre.
- À fournir par l'appelant : l'entrée (titres, statut, note, progression, total) et l'état sélectionné.
