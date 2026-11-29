# StatusBadge

Badge du statut d'une entrée de liste : une pastille de couleur (ou l'icône repeat) suivie du libellé, pour les six statuts.

- Couleurs : `status-current`, `status-repeating`, `status-completed`, `status-paused`, `status-dropped`, `status-planning`. La pastille porte la couleur ; le **libellé reste en `text`** pour garder le contraste dans les deux thèmes, et le statut n'est jamais signalé par la couleur seule.
- **En revisionnage / relecture** : même couleur que « En cours » (`status-repeating` = `{status-current}`), mais l'**icône Lucide `repeat`** (12 px) remplace la pastille. C'est l'icône, avec le libellé, qui distingue les deux statuts.
- Variante avec fond (`surface-2`, `radius-sm`) sur les couvertures et dans le panneau ; variante nue dans les lignes compactes et les tableaux.
- « Abandonné » est gris, jamais rouge (le rouge est réservé à `danger`, le rouge-orangé à l'accent).
- Libellés selon le média : « En cours » couvre « en visionnage » et « en lecture » (Watching / Reading) ; « En revisionnage » pour l'anime, « En relecture » pour le manga (Rewatching / Rereading).
- À fournir par l'appelant : le statut et le type de média (pour le libellé traduit).
