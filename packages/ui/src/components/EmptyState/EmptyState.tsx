// Empty state (UI-11, specs 7.3): nothing to show yet, and what to do next (« Aucun résultat » +
// réinitialiser, liste vide + découvrir / importer). Never a blank page (design system rule 2).
// Neutral tone, `inbox` icon by default (the caller may pick another, e.g. `search-x`).
import { Inbox } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { StateMessage } from '../StateMessage/StateMessage.js';
import type { StateMessageProps } from '../StateMessage/StateMessage.js';

export type EmptyStateProps = Omit<StateMessageProps, 'icon' | 'tone'> & {
  readonly icon?: LucideIcon | undefined;
};

export function EmptyState({ icon = Inbox, ...props }: EmptyStateProps) {
  return <StateMessage data-state="empty" icon={icon} {...props} />;
}
