# Provenance

Copie du design system « Torii — Design System » (artifact claude.ai, privé),
exportée le 28/11/2026, version 1795874999-6d23.

- `README.md` : règles du design system → copié en `packages/ui/README.md` par T-201.
- `tokens.json` : tokens (thèmes sombre et clair) → copié en `packages/ui/tokens/tokens.json` par T-201.
- `components/<Composant>/README.md` : règles d'usage de chaque composant de référence.
- `components/<Composant>/preview.html` : aperçu statique de référence. Il utilise les variables CSS
  des tokens (`var(--brand)`…) et ne s'affiche correctement que dans la page du design system.

- `screens/` : écrans du canevas « Torii — Maquettes », exportés le 18/12/2026 (voir `screens/README.md`).

Ce dossier est la copie de référence dans le dépôt (`design/`). Pour changer un token : modifier
d'abord le design system, puis recopier `tokens.json` ici et dans `packages/ui/tokens/`.
