# WorkCard

Carte d'une œuvre (anime ou manga) dans les grilles de couvertures : accueil, découverte, recherche, « Ma liste » en densité cartes.

- **Couverture** en `cover-ratio` (2:3), `radius-md`, bordure `border`. Image chargée directement depuis le CDN de la source (ADR-018) ; si elle manque ou échoue : repli neutre `surface-2` avec une icône Lucide `image` en `text-subtle`.
- **Titres** (ADR-014) : titre principal (langue de l'interface si connue, sinon titre par défaut) en `body-strong`, 2 lignes max ; titre par défaut dessous en `small` / `text-muted`, 1 ligne, masqué s'il est identique au titre principal (ex. « Death Note »).
- **Métadonnées** en `caption` / `text-subtle` : progression, format, année, nombre d'épisodes ou de chapitres.
- **Dans la liste de l'utilisateur** : badge de statut en haut à gauche (StatusBadge), barre de progression de 3 px en `brand` en bas de la couverture, bouton **+1** (Button principal `sm`) en bas à droite pour les œuvres en cours. Le +1 écrit d'abord en local (Dexie) puis se synchronise.
- **Grille** : `repeat(auto-fill, minmax(cover-min, 1fr))`, écart `space-4` (`space-3` sur mobile) ; le nombre de colonnes augmente avec la largeur, jusqu'à `content-max`.
- **États** : normal, titre long (ellipse), sans image (repli), chargement (squelette `surface-2`).
- Clic sur la carte : fiche de l'œuvre ; dans « Ma liste » : ouvre le panneau latéral d'édition.
- À fournir par l'appelant : l'œuvre (titres, URL de couverture, format, année, total), et si elle est dans la liste : statut et progression.
