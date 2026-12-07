// Offline state (UI-11 CA2, specs 7.3): a public page that is not available locally shows an
// explicit « hors ligne » message, never a blank page or a technical error. Polite live region, so
// losing the network while on the page is announced. Action: retry once the network is back.
import { WifiOff } from 'lucide-react';

import { StateMessage } from '../StateMessage/StateMessage.js';
import type { StateMessageProps } from '../StateMessage/StateMessage.js';

export type OfflineStateProps = Omit<StateMessageProps, 'icon' | 'tone'>;

export function OfflineState(props: OfflineStateProps) {
  return <StateMessage data-state="offline" role="status" icon={WifiOff} {...props} />;
}
