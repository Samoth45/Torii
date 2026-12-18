// Shared data of the country stories (CountrySelect, WhereToWatch). Same texts as apps/web/messages
// (`availability.*`). Not built (tsconfig.build.json).
import type { ComboboxOption } from '../primitives/Combobox/Combobox.js';
import type { CountrySelectLabels } from './CountrySelect/CountrySelect.js';

export const frCountries: readonly ComboboxOption[] = [
  { value: 'DE', label: 'Allemagne' },
  { value: 'BE', label: 'Belgique' },
  { value: 'CA', label: 'Canada' },
  { value: 'US', label: 'États-Unis' },
  { value: 'FR', label: 'France' },
  { value: 'JP', label: 'Japon' },
  { value: 'GB', label: 'Royaume-Uni' },
  { value: 'CH', label: 'Suisse' },
];

export const frCountryLabels: CountrySelectLabels = {
  label: 'Pays',
  placeholder: 'Choisir un pays',
  search: 'Rechercher un pays',
  empty: 'Aucun pays trouvé',
};
