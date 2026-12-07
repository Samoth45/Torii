// Story data of the screen states (EmptyState, ErrorState, OfflineState, ScreenSkeleton), with the
// generic French texts of apps/web/messages (`states.*`), and examples of screen-specific ones.
export const frStates = {
  loading: 'Chargement…',
  empty: {
    title: 'Aucun résultat',
    description: 'Aucune œuvre ne correspond à ces filtres.',
    action: 'Réinitialiser les filtres',
  },
  emptyList: {
    title: 'Liste vide',
    description: 'Ajouter des œuvres depuis Découvrir, ou importer une liste MyAnimeList.',
  },
  error: {
    title: 'Impossible de charger cette page',
    description: 'Source momentanément indisponible.',
    action: 'Réessayer',
  },
  offline: {
    title: 'Hors ligne',
    description: "Cette page n'est pas disponible sans connexion. Réessayer au retour du réseau.",
    action: 'Réessayer',
  },
} as const;
