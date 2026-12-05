---
name: new-ui-component
description: Create or change a component in packages/ui following the design system (tokens, stories for every state, accessibility).
---

# Create or change a UI component

Needs T-201 (Tailwind, shadcn, tokens) and T-202 (Storybook). Before them, stop and say so.

## 1. Read the design system

- `packages/ui/README.md` (copy of `design/README.md`): rules, the component's spec if it exists.
- `design/components/` for the reference markup of the component, if any.
- The requirement IDs of the task that concern it (`UI-*`, `NFR-A11Y-*`).

## 2. Choose the kind

- **Primitive**: a shadcn/ui component (`pnpm dlx shadcn@<version from specs 0.1> add <name>`)
  restyled with tokens; keep the shadcn API.
- **Business component** (`WorkCard`, `StatusBadge`…): composed of primitives, in its own folder
  `src/components/<ComponentName>/`.
- Before creating, search `src/` for an existing component that could take a variant instead.

## 3. Write it

- Presentational only: props in (data, translated strings or `t`, callbacks), no Dexie, no fetch,
  no next-intl lookup.
- Tokens only: `bg-surface-*`, `bg-brand`, `text-brand-text`, `text-text-muted`, `text-status-*`,
  typography tokens. No default Tailwind/shadcn colors or radii, no arbitrary values (`[…]`).
  The accent is `brand-*`; `bg-accent` is the shadcn hover surface.
- Status: label + optional icon, never color alone (`repeating` uses the Lucide `repeat` icon, D-19).
- Keyboard: every interactive part reachable and operable; visible focus ring; touch targets ≥ 40 px.
- Mobile first: works at 360 px without horizontal scroll.

## 4. Stories (`ComponentName.stories.tsx`, next to the component)

- One story per state: default, loading, empty, error, offline, and each variant.
- Check each story in both themes (dark is the default) and at 360 px.
- A `play` function for keyboard interaction where the component is interactive.
- Story test names carry the requirement IDs when they verify one (traceability).

## 5. Finish

- Export from `src/index.ts`.
- `pnpm --filter @torii/ui lint typecheck test` and `pnpm test-storybook` (axe must pass).
- If a token is missing, change the design system first (`design/`), then `tokens.json`, then
  `pnpm tokens`: never edit `tokens.css` by hand.
