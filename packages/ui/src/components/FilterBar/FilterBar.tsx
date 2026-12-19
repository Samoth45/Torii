'use client';
// Filters of the Discover page (DISC-02, specs 7.2, design/screens/Decouvrir*.dc.html): media type
// toggle, filter menus (one choice, several tags with a search, free text), active filters as
// removable chips with « Réinitialiser ». From md the menus sit in a row; below md one « Filtres (N) »
// button opens them in a sheet. Presentational: values, translated labels and callbacks come from
// the page, which keeps the state in the URL.
import { Check, ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { useId, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';
import { Button } from '../../primitives/Button/Button.js';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '../../primitives/Command/Command.js';
import { Input } from '../../primitives/Input/Input.js';
import { Popover, PopoverContent, PopoverTrigger } from '../../primitives/Popover/Popover.js';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '../../primitives/Sheet/Sheet.js';

export type FilterOption = { readonly value: string; readonly label: string };

const triggerClass = (active: boolean) =>
  cn(
    'relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-small whitespace-nowrap transition-colors touch-target',
    active
      ? 'border-brand bg-brand-soft text-body-strong text-brand-text'
      : 'border-border-strong bg-surface-1 text-text hover:bg-surface-2',
    focusRing,
  );

// --- Media type ---

export type SegmentedControlProps = {
  /** Accessible name of the group (« Type de média »). */
  readonly label: string;
  readonly options: readonly FilterOption[];
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly className?: string;
};

/** Buttons of which one is pressed (`aria-pressed`), e.g. Tout / Anime / Manga. */
export function SegmentedControl({
  label,
  options,
  value,
  onValueChange,
  className,
}: SegmentedControlProps) {
  return (
    <div
      role="group"
      aria-label={label}
      data-slot="segmented-control"
      className={cn(
        'grid auto-cols-fr grid-flow-col rounded-lg border border-border-strong bg-surface-1 p-0.5 md:inline-grid',
        className,
      )}
    >
      {options.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            onClick={() => {
              if (!pressed) onValueChange(option.value);
            }}
            className={cn(
              'relative h-10 cursor-pointer rounded-md px-4 text-body transition-colors md:h-9',
              pressed
                ? 'bg-brand-soft text-body-strong text-brand-text'
                : 'text-text hover:bg-surface-2',
              focusRing,
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

// --- Menus ---

type FilterMenuProps = {
  readonly trigger: ReactNode;
  readonly active: boolean;
  /** Accessible name of the open menu. */
  readonly label: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly children: ReactNode;
  readonly className?: string | undefined;
};

function FilterMenu({
  trigger,
  active,
  label,
  open,
  onOpenChange,
  children,
  className,
}: FilterMenuProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-slot="filter-trigger"
          className={cn(triggerClass(active), className)}
        >
          {trigger}
          <ChevronDown aria-hidden className="size-3.5 text-text-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label={label} align="start" className="w-64 p-0">
        {children}
      </PopoverContent>
    </Popover>
  );
}

export type FilterSelectProps = {
  readonly label: string;
  readonly options: readonly FilterOption[];
  readonly value: string | undefined;
  readonly onValueChange: (value: string | undefined) => void;
  /** Option that clears the filter (« Tous »). Without it, a value is always chosen (sort). */
  readonly clearLabel?: string;
  /** Trigger text when a value is chosen (« Statut : En cours »), translated by the caller. */
  readonly activeText?: (choice: string) => string;
  /** Fixed trigger text (sort: « Trier par Score »). */
  readonly triggerText?: ReactNode;
  readonly className?: string;
};

/** A menu of one choice (status, format, season, demographic, sort). */
export function FilterSelect({
  label,
  options,
  value,
  onValueChange,
  clearLabel,
  activeText,
  triggerText,
  className,
}: FilterSelectProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  const pick = (next: string | undefined) => {
    onValueChange(next);
    setOpen(false);
  };
  const choices: readonly { value: string | undefined; label: string }[] =
    clearLabel === undefined ? options : [{ value: undefined, label: clearLabel }, ...options];
  return (
    <FilterMenu
      label={label}
      open={open}
      onOpenChange={setOpen}
      active={clearLabel !== undefined && selected !== undefined}
      className={className}
      trigger={
        triggerText ??
        (selected === undefined ? label : (activeText?.(selected.label) ?? selected.label))
      }
    >
      <ul role="list" className="flex flex-col p-1">
        {choices.map((choice) => {
          const current = choice.value === (selected?.value ?? undefined);
          return (
            <li key={choice.value ?? ''}>
              <button
                type="button"
                aria-pressed={current}
                onClick={() => {
                  pick(choice.value);
                }}
                className={cn(
                  'flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2 text-left text-body text-text hover:bg-surface-2 md:h-8',
                  focusRing,
                )}
              >
                {choice.label}
                <Check
                  aria-hidden
                  className={cn('size-4 text-brand-text', current ? 'opacity-100' : 'opacity-0')}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </FilterMenu>
  );
}

export type TagPickerGroup = {
  /** Heading of the section (« Genres », « Autres tags »). */
  readonly heading: string;
  readonly options: readonly FilterOption[];
};

export type FilterTagPickerProps = {
  readonly label: string;
  readonly groups: readonly TagPickerGroup[];
  readonly values: readonly string[];
  readonly onValuesChange: (values: string[]) => void;
  /** Most values allowed; past it the unchosen options are disabled. */
  readonly max?: number;
  readonly labels: {
    readonly search: string;
    readonly empty: string;
    /** Trigger when tags are chosen: « Genres et tags : 2 ». */
    readonly count: (count: number) => string;
    /** Hidden text after a chosen tag, for screen readers (« sélectionné »). */
    readonly selected: string;
  };
  readonly className?: string;
};

/** Several tags from a long list, with a search field (genres and tags, exclusions). */
export function FilterTagPicker({
  label,
  groups,
  values,
  onValuesChange,
  max,
  labels,
  className,
}: FilterTagPickerProps) {
  const [open, setOpen] = useState(false);
  const chosen = new Set(values);
  const full = max !== undefined && values.length >= max;
  const hasOptions = groups.some((group) => group.options.length > 0);
  const toggle = (value: string) => {
    onValuesChange(chosen.has(value) ? values.filter((v) => v !== value) : [...values, value]);
  };
  return (
    <FilterMenu
      label={label}
      open={open}
      onOpenChange={setOpen}
      active={values.length > 0}
      className={className}
      trigger={values.length === 0 ? label : labels.count(values.length)}
    >
      {hasOptions ? (
        <Command label={labels.search}>
          <CommandInput placeholder={labels.search} />
          <CommandList label={label}>
            <CommandEmpty>{labels.empty}</CommandEmpty>
            {groups
              .filter((group) => group.options.length > 0)
              .map((group) => (
                <CommandGroup key={group.heading} heading={group.heading}>
                  {group.options.map((option) => {
                    const selected = chosen.has(option.value);
                    return (
                      <CommandItem
                        key={option.value}
                        value={option.value}
                        keywords={[option.label]}
                        disabled={full && !selected}
                        data-checked={selected || undefined}
                        onSelect={() => {
                          toggle(option.value);
                        }}
                      >
                        {option.label}
                        {selected ? <span className="sr-only">{labels.selected}</span> : null}
                        <Check
                          aria-hidden
                          className={cn(
                            'ml-auto text-brand-text',
                            selected ? 'opacity-100' : 'opacity-0',
                          )}
                        />
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
          </CommandList>
        </Command>
      ) : (
        // No option at all (list unavailable): only the message, no empty listbox (Combobox).
        <p className="px-3 py-6 text-center text-body text-text-muted">{labels.empty}</p>
      )}
    </FilterMenu>
  );
}

export type FilterTextFieldProps = {
  readonly label: string;
  readonly value: string | undefined;
  readonly onValueChange: (value: string | undefined) => void;
  readonly inputMode?: 'text' | 'numeric';
  readonly labels: {
    readonly apply: string;
    readonly clear: string;
    /** Trigger when a value is set: « Studio : madhouse ». */
    readonly active: (value: string) => string;
  };
  readonly className?: string;
};

/** A free value typed then applied (studio, year). An empty field clears the filter. */
export function FilterTextField({
  label,
  value,
  onValueChange,
  inputMode = 'text',
  labels,
  className,
}: FilterTextFieldProps) {
  const [open, setOpen] = useState(false);
  const inputId = useId();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = new FormData(event.currentTarget).get('value');
    const next = typeof typed === 'string' ? typed.trim() : '';
    onValueChange(next === '' ? undefined : next);
    setOpen(false);
  };
  return (
    <FilterMenu
      label={label}
      open={open}
      onOpenChange={setOpen}
      active={value !== undefined}
      className={className}
      trigger={value === undefined ? label : labels.active(value)}
    >
      <form onSubmit={submit} className="flex flex-col gap-3 p-3">
        <label htmlFor={inputId} className="text-small text-text-muted">
          {label}
        </label>
        <Input
          id={inputId}
          name="value"
          defaultValue={value ?? ''}
          inputMode={inputMode}
          pattern={inputMode === 'numeric' ? '[0-9]{4}' : undefined}
          autoComplete="off"
        />
        <div className="flex justify-end gap-2">
          {value === undefined ? null : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onValueChange(undefined);
                setOpen(false);
              }}
            >
              {labels.clear}
            </Button>
          )}
          <Button type="submit" size="sm">
            {labels.apply}
          </Button>
        </div>
      </form>
    </FilterMenu>
  );
}

/** A thin rule then a caption before filters of one type (« Anime seulement »). */
export function FilterGroupLabel({ children }: { readonly children: ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-caption text-text-subtle">
      <span aria-hidden className="hidden h-6 w-px bg-border md:block" />
      {children}
    </span>
  );
}

// --- Active filters ---

export type FilterChip = { readonly id: string; readonly label: string };

export type FilterBarLabels = {
  /** Mobile button: « Filtres (3) ». */
  readonly filters: (count: number) => string;
  /** Title of the mobile sheet. */
  readonly sheetTitle: string;
  readonly close: string;
  /** Name of the chips list (« Filtres actifs »). */
  readonly activeFilters: string;
  readonly remove: (label: string) => string;
  readonly reset: string;
};

export type FilterBarProps = {
  /** The search form of the page. */
  readonly search: ReactNode;
  /** The media type toggle. */
  readonly mediaType: ReactNode;
  /** Filter menus, in a row from md and in the sheet below. */
  readonly filters: ReactNode;
  readonly sort: ReactNode;
  readonly chips: readonly FilterChip[];
  readonly onRemoveChip: (id: string) => void;
  readonly onReset: () => void;
  /** At the end of the chips row (« Copier le lien »), from md. */
  readonly actions?: ReactNode;
  readonly labels: FilterBarLabels;
  readonly className?: string;
};

export function FilterBar({
  search,
  mediaType,
  filters,
  sort,
  chips,
  onRemoveChip,
  onReset,
  actions,
  labels,
  className,
}: FilterBarProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  return (
    <div data-slot="filter-bar" className={cn('flex flex-col gap-3 md:gap-4', className)}>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
        <div className="min-w-0 md:max-w-180 md:flex-1">{search}</div>
        {mediaType}
      </div>
      <div className="hidden flex-wrap items-center gap-2 md:flex">
        {filters}
        <div className="ml-auto">{sort}</div>
      </div>
      <div className="grid grid-cols-2 gap-2 md:hidden">
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              className={cn(triggerClass(chips.length > 0), 'h-11 justify-center text-body')}
            >
              <SlidersHorizontal aria-hidden className="size-4" />
              {labels.filters(chips.length)}
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" closeLabel={labels.close} aria-describedby={undefined}>
            <SheetHeader>
              <SheetTitle>{labels.sheetTitle}</SheetTitle>
            </SheetHeader>
            <div className="flex flex-wrap items-center gap-2 p-4">{filters}</div>
          </SheetContent>
        </Sheet>
        <div className="[&>button]:h-11 [&>button]:w-full [&>button]:justify-center">{sort}</div>
      </div>
      {chips.length === 0 && actions === undefined ? null : (
        <div className="flex items-center gap-2">
          {chips.length === 0 ? null : (
            <ul
              aria-label={labels.activeFilters}
              role="list"
              className="flex min-w-0 items-center gap-2 overflow-x-auto py-1 md:flex-wrap"
            >
              {chips.map((chip) => (
                <li key={chip.id} className="shrink-0">
                  <button
                    type="button"
                    aria-label={labels.remove(chip.label)}
                    onClick={() => {
                      onRemoveChip(chip.id);
                    }}
                    className={cn(
                      'relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border-strong bg-surface-2 pr-2 pl-3 text-small text-text touch-target md:h-7',
                      focusRing,
                    )}
                  >
                    {chip.label}
                    <X aria-hidden className="size-3.5 text-text-muted" />
                  </button>
                </li>
              ))}
              <li className="shrink-0">
                <Button variant="ghost" size="sm" onClick={onReset} className="text-brand-text">
                  {labels.reset}
                </Button>
              </li>
            </ul>
          )}
          {/* Wide screens only, as the mobile mockup: the chips keep the row. */}
          {actions === undefined ? null : (
            <div className="ml-auto hidden shrink-0 md:block">{actions}</div>
          )}
        </div>
      )}
    </div>
  );
}
