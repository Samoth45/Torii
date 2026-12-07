'use client';
// Global search of the top bar (UI-03, UI-04, design/components/TopBar): always visible from
// `breakpoint-md`, with the `/` hint. Below md it becomes an icon button that opens a full-screen
// field. The `/` key focuses the field (or opens it on mobile), except while the user is typing
// (`shouldFocusSearch`). Submitting an empty query does nothing.
// Presentational: the caller passes the translated labels and handles the query (`onSearch`).
import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, Ref } from 'react';

import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';
import { Button } from '../../primitives/Button/Button.js';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '../../primitives/Dialog/Dialog.js';
import { Input } from '../../primitives/Input/Input.js';
import { shouldFocusSearch } from './search-shortcut.js';

export type SearchFieldLabels = {
  /** Accessible name of the field, e.g. « Rechercher ». */
  readonly label: string;
  /** « Rechercher un anime, un manga… » */
  readonly placeholder: string;
  /** Mobile: name of the icon button that opens the full-screen field. */
  readonly open: string;
  /** Mobile: name of the close button of the full-screen field. */
  readonly close: string;
};

export type SearchFieldProps = {
  readonly labels: SearchFieldLabels;
  /** Called with the trimmed, non-empty query. */
  readonly onSearch: (query: string) => void;
  readonly defaultValue?: string;
  /** Listen to the `/` key on the document (one search field per page). */
  readonly shortcut?: boolean;
  readonly className?: string;
};

const SHORTCUT = '/';

function SearchForm({
  labels,
  defaultValue,
  onSubmit,
  inputRef,
  autoFocus,
  className,
}: {
  readonly labels: SearchFieldLabels;
  readonly defaultValue: string;
  readonly onSubmit: (query: string) => void;
  readonly inputRef?: Ref<HTMLInputElement>;
  readonly autoFocus?: boolean;
  readonly className?: string;
}) {
  const [query, setQuery] = useState(defaultValue);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed !== '') onSubmit(trimmed);
  };
  return (
    <form role="search" onSubmit={submit} className={cn('relative flex items-center', className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute left-3 size-4 text-text-subtle"
        strokeWidth={2}
      />
      <Input
        ref={inputRef}
        type="search"
        name="q"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
        aria-label={labels.label}
        aria-keyshortcuts={SHORTCUT}
        placeholder={labels.placeholder}
        autoComplete="off"
        enterKeyHint="search"
        autoFocus={autoFocus}
        className="bg-surface-2 pr-10 pl-9 [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd
        aria-hidden
        className="pointer-events-none absolute right-3 rounded-sm border border-border-strong px-1.5 text-caption text-text-muted"
      >
        {SHORTCUT}
      </kbd>
    </form>
  );
}

export function SearchField({
  labels,
  onSearch,
  defaultValue = '',
  shortcut = true,
  className,
}: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!shortcut) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!shouldFocusSearch(event)) return;
      event.preventDefault();
      const input = inputRef.current;
      // Below md the inline field is hidden: open the full-screen one instead.
      if (input !== null && input.offsetParent !== null) {
        input.focus();
        input.select();
      } else {
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [shortcut]);

  return (
    <div data-slot="search-field" className={cn('flex min-w-0 items-center', className)}>
      <SearchForm
        labels={labels}
        defaultValue={defaultValue}
        onSubmit={onSearch}
        inputRef={inputRef}
        className="hidden w-full md:flex"
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={labels.open}
            title={labels.open}
            className={cn('md:hidden', focusRing)}
          >
            <Search aria-hidden />
          </Button>
        </DialogTrigger>
        <DialogContent
          closeLabel={labels.close}
          aria-describedby={undefined}
          className="top-0 left-0 h-dvh max-w-none translate-x-0 translate-y-0 content-start rounded-none border-0 p-4 pr-14 md:max-w-none"
        >
          <DialogTitle className="sr-only">{labels.label}</DialogTitle>
          <SearchForm
            labels={labels}
            defaultValue={defaultValue}
            autoFocus
            onSubmit={(query) => {
              setOpen(false);
              onSearch(query);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
