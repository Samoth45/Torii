// Error state (UI-11, specs 7.3): what went wrong and what to do (« Réessayer », « Exporter »).
// Announced at once (`role="alert"`). `danger` icon, the title carries the meaning (never color
// alone). The server sends codes only: the caller translates `errors.<CODE>` into the text.
import { TriangleAlert } from 'lucide-react';

import { StateMessage } from '../StateMessage/StateMessage.js';
import type { StateMessageProps } from '../StateMessage/StateMessage.js';

export type ErrorStateProps = Omit<StateMessageProps, 'icon' | 'tone'>;

export function ErrorState(props: ErrorStateProps) {
  return (
    <StateMessage data-state="error" role="alert" icon={TriangleAlert} tone="danger" {...props} />
  );
}
