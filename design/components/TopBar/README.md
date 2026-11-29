# TopBar

Barre de navigation du haut, présente sur toutes les pages (choix d'une barre en haut plutôt qu'une barre latérale).

- Hauteur `topbar-height`, fond `surface-1`, bordure basse `border`, marges latérales `space-8` (`space-4` sur mobile).
- Contenu, de gauche à droite : **logo** (composant Logo, variante `lockup` : symbole 24 px + « Torii » en Inter 600, 16 px, `text` ; lien vers l'accueil), navigation (Accueil, Découvrir, Ma liste, Stats), **recherche toujours visible** (raccourci `/`), puis à droite l'indicateur de sync (SyncIndicator), l'avatar et le menu compte / réglages (thème, langue, densité).
- Lien actif : fond `brand-soft`, texte `brand-text`.
- Mode invité : l'avatar est remplacé par « Se connecter » (Button secondaire `sm`).
- **Mobile** (sous `breakpoint-md`) : le logo passe en variante `mark` (symbole seul, 24 px) ; la navigation disparaît de la barre (elle passe dans BottomTabBar) ; la recherche devient une icône qui ouvre un champ plein écran.
- À fournir par l'appelant : la page active, l'état de connexion, l'état de sync.
