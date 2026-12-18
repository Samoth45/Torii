import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { frCountries, frCountryLabels } from '../countries.fixtures.js';
import { CountrySelect } from '../CountrySelect/CountrySelect.js';
import { WhereToWatch } from './WhereToWatch.js';
import type { WatchPlatform, WhereToWatchLabels } from './WhereToWatch.js';

const labels: WhereToWatchLabels = {
  title: 'Où regarder',
  loading: 'Chargement des disponibilités…',
  countryRequired: 'Choisir un pays pour voir les plateformes.',
  unknown: 'Disponibilité inconnue.',
  none: 'Aucune plateforme dans ce pays.',
  seriesFallback: 'Disponibilités de la série',
  attribution: 'Données de disponibilité : JustWatch',
  viewOnTmdb: 'Voir sur TMDB',
};

/** A made-up platform logo (no network in story tests). */
const logo = (hue: number): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="hsl(${String(hue)} 60% 45%)"/></svg>`,
  )}`;

const platforms: WatchPlatform[] = [
  { id: 283, name: 'Crunchyroll', logoUrl: logo(30), offers: 'Abonnement' },
  { id: 8, name: 'Netflix', logoUrl: logo(0), offers: 'Abonnement' },
  { id: 2, name: 'Apple TV', logoUrl: null, offers: 'Location, Achat' },
];

const select = (value: string | null) => (
  <CountrySelect
    countries={frCountries}
    value={value}
    onValueChange={() => undefined}
    labels={frCountryLabels}
  />
);

const meta = {
  title: 'Works/WhereToWatch',
  component: WhereToWatch,
  args: {
    state: 'listed',
    labels,
    countrySelect: select('FR'),
    platforms,
    tmdbLink: 'https://www.themoviedb.org/tv/209867-frieren/watch?locale=FR',
  },
} satisfies Meta<typeof WhereToWatch>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Loading: Story = { args: { state: 'loading' } };

/** No country set (DISPO-02): the selector waits for a choice. */
export const CountryRequired: Story = {
  args: { state: 'country_required', countrySelect: select(null) },
};

/** No match with the source (DISPO-01 CA3). */
export const Unknown: Story = { args: { state: 'unknown' } };

/** Nothing in that country. */
export const NoPlatform: Story = { args: { platforms: [], tmdbLink: null } };

/** The season has no platform: those of the series (DISPO-01 CA4). */
export const SeriesFallback: Story = { args: { seriesFallback: true } };

export const CountryRequiredSelector: Story = {
  name: '[DISPO-02] country selector appears when no country is set',
  args: { state: 'country_required', countrySelect: select(null) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const section = canvas.getByRole('region', { name: labels.title });
    await expect(
      within(section).getByRole('combobox', { name: frCountryLabels.label }),
    ).toHaveTextContent(frCountryLabels.placeholder);
    await expect(section).toHaveTextContent(labels.countryRequired);
    await expect(within(section).queryByRole('list')).toBeNull();
  },
};

export const Attribution: Story = {
  name: '[DISPO-01] availability block credits JustWatch in text',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const section = canvas.getByRole('region', { name: labels.title });
    // The country in use stays visible above the platforms.
    await expect(within(section).getByRole('combobox')).toHaveTextContent('France');
    await expect(within(section).getAllByRole('listitem')).toHaveLength(3);
    await expect(section).toHaveTextContent(labels.attribution);
    await expect(within(section).getByRole('link', { name: labels.viewOnTmdb })).toHaveAttribute(
      'href',
      'https://www.themoviedb.org/tv/209867-frieren/watch?locale=FR',
    );
  },
};
