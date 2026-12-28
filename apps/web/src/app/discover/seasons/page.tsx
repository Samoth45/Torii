// `/discover/seasons` opens the current season (DISC-03 CA1).
import { redirect } from 'next/navigation';

import { currentSeasonHref } from '../../../features/navigation/routes';

export const dynamic = 'force-dynamic';

export default function SeasonsPage() {
  redirect(currentSeasonHref(Date.now()));
}
