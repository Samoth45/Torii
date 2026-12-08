// Keyboard focus of the design system (NFR-A11Y-01, design/components/Button): a 2 px `focus-ring`
// outline, 2 px outside the control. No `outline-none` before it: in Tailwind 4 it sets the outline
// style to `none`, which the focus-visible width would then inherit.
export const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-focus-ring';

// Items of a menu or a list (DropdownMenu, Select, Command): focus moves without leaving the list,
// so the highlighted item gets the hover surface and the same ring, drawn inside the item.
export const itemFocus =
  'outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-highlighted:outline-2 data-highlighted:-outline-offset-2 data-highlighted:outline-solid data-highlighted:outline-focus-ring data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground data-[selected=true]:outline-2 data-[selected=true]:-outline-offset-2 data-[selected=true]:outline-solid data-[selected=true]:outline-focus-ring';
