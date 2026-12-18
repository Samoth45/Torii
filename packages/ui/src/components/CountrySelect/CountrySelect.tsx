'use client';
// Country of « Où regarder » (DISPO-01, DISPO-02, PREF-01): a searchable list (Combobox) with a
// visible label. The caller gives the countries with their translated names (Intl.DisplayNames)
// and stores the choice. Picking the chosen country again keeps it: a country cannot be cleared.
import { useId } from 'react';

import { Combobox } from '../../primitives/Combobox/Combobox.js';
import type { ComboboxOption } from '../../primitives/Combobox/Combobox.js';
import { cn } from '../../lib/utils.js';

export type CountrySelectLabels = {
  /** Visible label (« Pays »). */
  readonly label: string;
  /** Trigger text before a choice (« Choisir un pays »). */
  readonly placeholder: string;
  readonly search: string;
  readonly empty: string;
};

export type CountrySelectProps = {
  /** ISO 3166-1 alpha-2 codes with their translated names, in display order. */
  readonly countries: readonly ComboboxOption[];
  readonly value: string | null;
  readonly onValueChange: (country: string) => void;
  readonly labels: CountrySelectLabels;
  readonly className?: string;
};

export function CountrySelect({
  countries,
  value,
  onValueChange,
  labels,
  className,
}: CountrySelectProps) {
  const id = useId();
  return (
    <div data-slot="country-select" className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-small text-text-muted">
        {labels.label}
      </label>
      <Combobox
        id={id}
        options={countries}
        value={value}
        onValueChange={(country) => {
          if (country !== null) onValueChange(country);
        }}
        labels={{ placeholder: labels.placeholder, search: labels.search, empty: labels.empty }}
        className="w-full md:w-64"
      />
    </div>
  );
}
