import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../../primitives/Button/Button.js';
import { Input } from '../../primitives/Input/Input.js';
import {
  FilterBar,
  FilterGroupLabel,
  FilterSelect,
  FilterTagPicker,
  FilterTextField,
  SegmentedControl,
} from './FilterBar.js';
import type { FilterChip, TagPickerGroup } from './FilterBar.js';

const TAGS: readonly TagPickerGroup[] = [
  {
    heading: 'Genres',
    options: [
      { value: 'action', label: 'Action' },
      { value: 'adventure', label: 'Aventure' },
      { value: 'comedy', label: 'Comédie' },
      { value: 'fantasy', label: 'Fantasy' },
      { value: 'romance', label: 'Romance' },
      { value: 'sci-fi', label: 'Science-fiction' },
    ],
  },
  {
    heading: 'Autres tags',
    options: [
      { value: 'isekai', label: 'Isekai' },
      { value: 'iyashikei', label: 'Iyashikei (apaisant)' },
      { value: 'school', label: 'École' },
      { value: 'time travel', label: 'Voyage dans le temps' },
    ],
  },
];

const labelOf = (key: string) =>
  TAGS.flatMap((group) => group.options).find((option) => option.value === key)?.label ?? key;

const STATUS = [
  { value: 'finished', label: 'Terminé' },
  { value: 'ongoing', label: 'En cours' },
  { value: 'upcoming', label: 'À venir' },
];
const SORT = [
  { value: 'score', label: 'Score' },
  { value: 'year', label: 'Année' },
  { value: 'title', label: 'Titre' },
];

type DemoState = {
  type: string;
  genres: string[];
  exclude: string[];
  status: string | undefined;
  studio: string | undefined;
  sort: string;
};

const EMPTY: DemoState = {
  type: 'all',
  genres: [],
  exclude: [],
  status: undefined,
  studio: undefined,
  sort: 'score',
};

/** The bar wired to a local state, as the Discover page wires it to the URL. */
function Demo({ initial, tags = TAGS }: { initial: DemoState; tags?: readonly TagPickerGroup[] }) {
  const [state, setState] = useState(initial);
  const chips: FilterChip[] = [
    ...state.genres.map((key) => ({ id: `genre:${key}`, label: labelOf(key) })),
    ...state.exclude.map((key) => ({ id: `exclude:${key}`, label: `Sans : ${labelOf(key)}` })),
    ...(state.status === undefined
      ? []
      : [{ id: 'status', label: STATUS.find((s) => s.value === state.status)?.label ?? '' }]),
    ...(state.studio === undefined ? [] : [{ id: 'studio', label: `Studio : ${state.studio}` }]),
  ];
  const remove = (id: string) => {
    const [kind, key] = id.split(':');
    setState((s) => ({
      ...s,
      genres: kind === 'genre' ? s.genres.filter((g) => g !== key) : s.genres,
      exclude: kind === 'exclude' ? s.exclude.filter((g) => g !== key) : s.exclude,
      status: kind === 'status' ? undefined : s.status,
      studio: kind === 'studio' ? undefined : s.studio,
    }));
  };
  const tagLabels = {
    search: 'Rechercher un tag',
    empty: 'Aucun tag',
    selected: 'sélectionné',
  };
  return (
    <FilterBar
      search={
        <form role="search" aria-label="Rechercher">
          <Input aria-label="Rechercher un titre" placeholder="Rechercher un titre…" />
        </form>
      }
      mediaType={
        <SegmentedControl
          label="Type de média"
          value={state.type}
          onValueChange={(type) => {
            setState((s) => ({ ...s, type }));
          }}
          options={[
            { value: 'all', label: 'Tout' },
            { value: 'anime', label: 'Anime' },
            { value: 'manga', label: 'Manga' },
          ]}
        />
      }
      filters={
        <>
          <FilterTagPicker
            label="Genres et tags"
            groups={tags}
            values={state.genres}
            max={10}
            onValuesChange={(genres) => {
              setState((s) => ({ ...s, genres }));
            }}
            labels={{ ...tagLabels, count: (n) => `Genres et tags : ${String(n)}` }}
          />
          <FilterTagPicker
            label="Exclure"
            groups={tags}
            values={state.exclude}
            max={10}
            onValuesChange={(exclude) => {
              setState((s) => ({ ...s, exclude }));
            }}
            labels={{ ...tagLabels, count: (n) => `Exclure : ${String(n)}` }}
          />
          <FilterSelect
            label="Statut"
            clearLabel="Tous"
            options={STATUS}
            value={state.status}
            activeText={(choice) => `Statut : ${choice}`}
            onValueChange={(status) => {
              setState((s) => ({ ...s, status }));
            }}
          />
          <FilterGroupLabel>Anime seulement</FilterGroupLabel>
          <FilterTextField
            label="Studio"
            value={state.studio}
            onValueChange={(studio) => {
              setState((s) => ({ ...s, studio }));
            }}
            labels={{
              apply: 'Appliquer',
              clear: 'Effacer',
              active: (value) => `Studio : ${value}`,
            }}
          />
        </>
      }
      sort={
        <FilterSelect
          label="Trier par"
          options={SORT}
          value={state.sort}
          triggerText={`Trier par ${SORT.find((s) => s.value === state.sort)?.label ?? ''}`}
          onValueChange={(sort) => {
            setState((s) => ({ ...s, sort: sort ?? 'score' }));
          }}
        />
      }
      chips={chips}
      onRemoveChip={remove}
      onReset={() => {
        setState((s) => ({ ...EMPTY, type: s.type }));
      }}
      actions={
        <Button variant="secondary" size="sm">
          Copier le lien
        </Button>
      }
      labels={{
        filters: (count) => (count === 0 ? 'Filtres' : `Filtres (${String(count)})`),
        sheetTitle: 'Filtres',
        close: 'Fermer',
        activeFilters: 'Filtres actifs',
        remove: (label) => `Retirer le filtre ${label}`,
        reset: 'Réinitialiser',
      }}
    />
  );
}

const meta = {
  title: 'Components/FilterBar',
  component: Demo,
  args: { initial: EMPTY },
} satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The menus sit in a row from md. */
const desktop = { viewport: { value: '100pct-100pct' } } as const;

export const Default: Story = { globals: desktop };

export const ActiveFilters: Story = {
  args: {
    initial: {
      ...EMPTY,
      genres: ['fantasy', 'adventure'],
      exclude: ['romance'],
      status: 'ongoing',
      studio: 'madhouse',
    },
  },
  globals: desktop,
};

export const Light: Story = {
  ...ActiveFilters,
  globals: { ...desktop, theme: 'light' },
};

/** The tag list could not be read: the menus show only their message. */
export const TagsUnavailable: Story = {
  args: { tags: [] },
  globals: desktop,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByRole('button', { name: 'Genres et tags' })[0]!);
    const message = within(document.body).getByText('Aucun tag');
    await waitFor(() => expect(message).toBeVisible());
  },
};

/** Below md: one « Filtres (N) » button opens the menus in a sheet. */
export const Mobile: Story = {
  ...ActiveFilters,
  globals: {},
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Filtres (5)' }));
    const sheet = within(document.body).getByRole('dialog', { name: 'Filtres' });
    await expect(within(sheet).getByRole('button', { name: 'Genres et tags : 2' })).toBeVisible();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Fermer' }));
  },
};

export const MobileLight: Story = {
  ...ActiveFilters,
  globals: { theme: 'light' },
};

export const Keyboard: Story = {
  name: '[DISC-02] active filters are visible and resettable',
  globals: desktop,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(document.body);
    // Pick two genres from the searchable list, with the keyboard.
    await userEvent.click(canvas.getByRole('button', { name: 'Genres et tags' }));
    await userEvent.keyboard('fanta');
    await userEvent.keyboard('{Enter}');
    await userEvent.clear(body.getByPlaceholderText('Rechercher un tag'));
    await userEvent.keyboard('aventure{Enter}');
    await userEvent.keyboard('{Escape}');
    await expect(canvas.getByRole('button', { name: 'Genres et tags : 2' })).toBeVisible();
    const chips = canvas.getByRole('list', { name: 'Filtres actifs' });
    await expect(
      within(chips).getByRole('button', { name: 'Retirer le filtre Fantasy' }),
    ).toBeVisible();
    // One chip removed, then everything reset.
    await userEvent.click(within(chips).getByRole('button', { name: 'Retirer le filtre Fantasy' }));
    await expect(canvas.getByRole('button', { name: 'Genres et tags : 1' })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Réinitialiser' }));
    await expect(canvas.queryByRole('list', { name: 'Filtres actifs' })).toBeNull();
    await expect(canvas.getByRole('button', { name: 'Genres et tags' })).toBeVisible();
  },
};
