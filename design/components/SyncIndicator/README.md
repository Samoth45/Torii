# SyncIndicator

Indicateur d'état de la synchronisation local-first (SYNC-02), toujours visible dans la barre du haut pour un compte connecté.

- États : **À jour** (pastille `status-completed`), **Synchronisation…** avec le nombre d'opérations en attente (`status-paused`), **Hors ligne** avec le nombre en attente (anneau `status-dropped`), **Erreur** (`danger`, cliquable pour réessayer ou voir le détail).
- Forme pilule (`radius-full`), bordure `border`, texte `text-muted`.
- Mode invité : non affiché (rien n'est synchronisé), ou remplacé par un lien discret « Se connecter pour synchroniser ».
- Sur mobile : réduit à la pastille seule, le libellé apparaît au toucher.
- À fournir par l'appelant : l'état et le nombre d'opérations dans la file locale (Dexie).
