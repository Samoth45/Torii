import { formatProgress, type ListEntry } from '@v10/shared';
import { StatusBadge } from '@v10/ui';

const entry: ListEntry = { workId: '0b3c1f9e-2a4d-4c8e-9f1a-6d2b7e8c9a10', status: 'current', progress: 3 };

export default function HomePage() {
  return (
    <main>
      <h1>V-10</h1>
      <StatusBadge status={entry.status} label="En cours" />
      <p>{formatProgress(entry, 12)}</p>
    </main>
  );
}
