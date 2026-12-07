'use client';
// Combobox (specs 7.2): the shadcn/ui pattern, a Popover holding a Command list, so a long list can be
// searched (CountrySelect, filters). The trigger is a field-like button with role `combobox`; the
// search field keeps the focus while the arrows move in the list, Enter picks and closes, Escape
// closes and gives the focus back to the trigger. Picking the selected option again clears it.
import { Check, ChevronsUpDown } from 'lucide-react';
import { useState } from 'react';

import { fieldBase, fieldHeight } from '../../lib/field.js';
import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '../Command/Command.js';
import { Popover, PopoverContent, PopoverTrigger } from '../Popover/Popover.js';

export type ComboboxOption = { readonly value: string; readonly label: string };

export type ComboboxProps = {
  readonly options: readonly ComboboxOption[];
  readonly value: string | null;
  readonly onValueChange: (value: string | null) => void;
  /** Translated texts: empty trigger, search field (placeholder and name), no result. */
  readonly labels: {
    readonly placeholder: string;
    readonly search: string;
    readonly empty: string;
  };
  /** Accessible name of the trigger when no <label htmlFor={id}> names it. */
  readonly 'aria-label'?: string;
  readonly id?: string;
  readonly disabled?: boolean;
  readonly defaultOpen?: boolean;
  readonly className?: string;
};

export function Combobox({
  options,
  value,
  onValueChange,
  labels,
  'aria-label': ariaLabel,
  id,
  disabled,
  defaultOpen = false,
  className,
}: ComboboxProps) {
  const [open, setOpen] = useState(defaultOpen);
  const selected = options.find((option) => option.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          id={id}
          aria-label={ariaLabel}
          aria-expanded={open}
          disabled={disabled}
          data-slot="combobox-trigger"
          className={cn(
            fieldBase,
            fieldHeight,
            'flex cursor-pointer items-center justify-between gap-2 text-left',
            selected === undefined && 'text-text-subtle',
            focusRing,
            className,
          )}
        >
          <span className="truncate">{selected?.label ?? labels.placeholder}</span>
          <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-text-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={labels.search}
        className="w-radix-popover-trigger min-w-56 p-0"
        align="start"
      >
        {options.length === 0 ? (
          // No option at all: only the message. An empty listbox, or a search field controlling
          // it, is not valid ARIA.
          <p className="py-6 text-center text-body text-text-muted">{labels.empty}</p>
        ) : (
          <Command label={labels.search}>
            <CommandInput placeholder={labels.search} />
            <CommandList label={labels.search}>
              <CommandEmpty>{labels.empty}</CommandEmpty>
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={option.value}
                    keywords={[option.label]}
                    onSelect={() => {
                      onValueChange(option.value === value ? null : option.value);
                      setOpen(false);
                    }}
                  >
                    {option.label}
                    <Check
                      aria-hidden
                      className={cn(
                        'ml-auto text-brand-text',
                        option.value === value ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}
