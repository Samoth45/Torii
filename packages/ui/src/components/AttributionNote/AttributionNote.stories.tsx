import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { AttributionNote } from './AttributionNote.js';

const credits = [
  'Catalogue : anime-offline-database (cedya77) et manami-project, ODbL 1.0',
  'Titres, personnages et staff : MyAnimeList (via Tenrai)',
  'Synopsis et images : TMDB',
];

const meta = {
  title: 'Works/AttributionNote',
  component: AttributionNote,
  args: {
    label: 'Sources des données',
    credits,
    sources: { href: '/sources', label: 'Sources et attributions' },
  },
} satisfies Meta<typeof AttributionNote>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

/** Enrichment unavailable: the catalog credit alone. */
export const CatalogOnly: Story = { args: { credits: credits.slice(0, 1) } };

/** No credit: nothing is rendered. */
export const Empty: Story = { args: { credits: [] } };

export const Credits: Story = {
  name: '[CAT-08] attribution note lists each source',
  play: async ({ canvas }) => {
    const section = canvas.getByRole('region', { name: 'Sources des données' });
    for (const credit of credits) await expect(section).toHaveTextContent(credit);
    await expect(canvas.getByRole('link', { name: 'Sources et attributions' })).toHaveAttribute(
      'href',
      '/sources',
    );
  },
};
