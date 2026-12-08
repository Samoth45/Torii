import type { ListStatus } from '@v10/shared';

export interface StatusBadgeProps {
  /** V10_DOCGEN_MARKER : statut de suivi affiché par le badge. */
  status: ListStatus;
  /** Libellé lisible, déjà traduit. */
  label: string;
  /** Taille du badge. */
  size?: 'sm' | 'md';
}

const colors: Record<ListStatus, string> = {
  planned: '#3b5bdb',
  current: '#1e6b30',
  completed: '#5f3dc4',
  paused: '#8a5a00',
  dropped: '#c92a2a',
};

/** Badge de statut d'une entrée de liste. */
export function StatusBadge({ status, label, size = 'md' }: StatusBadgeProps) {
  return (
    <span
      data-status={status}
      style={{
        background: colors[status],
        color: '#ffffff',
        padding: size === 'sm' ? '2px 6px' : '4px 10px',
        borderRadius: 6,
        fontSize: size === 'sm' ? 12 : 14,
      }}
    >
      {label}
    </span>
  );
}
