# Button

Bouton d'action, en quatre variantes : principal (accent), secondaire, discret et danger.

- **Principal** (`brand` / `on-brand`, survol `brand-hover`) : une seule action principale par zone (« Ajouter à ma liste », « Enregistrer »).
- **Secondaire** (`surface-1`, bordure `border-strong`) : actions de même niveau qui ne sont pas l'action principale.
- **Discret** (`text-muted`, fond au survol `surface-2`) : annuler, actions de barre d'outils.
- **Danger** (bordure et texte `danger`) : actions destructrices, toujours avec une confirmation.
- Tailles : 36 px (défaut), 28 px (`sm`, dans les cartes et lignes). Sur mobile, cible tactile ≥ 40 px.
- Arrondi `radius-md`. Focus : contour 2 px `focus-ring`, décalé de 2 px.
- À fournir par l'appelant : libellé (traduit FR/EN), icône Lucide optionnelle à gauche, état de chargement (spinner à la place de l'icône, bouton désactivé).
