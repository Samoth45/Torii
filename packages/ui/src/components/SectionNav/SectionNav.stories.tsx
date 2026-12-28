import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { SectionNav } from './SectionNav.js';
import type { SectionNavItem } from './SectionNav.js';

const fr: readonly SectionNavItem[] = [
  { key: 'search', href: '#/discover', label: 'Recherche' },
  { key: 'seasons', href: '#/discover/seasons/2026/fall', label: 'Saisons' },
  { key: 'rankings', href: '#/discover/rankings/anime', label: 'Classements' },
  { key: 'popular', href: '#/discover/popular', label: 'Populaire' },
];

const en: readonly SectionNavItem[] = [
  { key: 'search', href: '#/discover', label: 'Search' },
  { key: 'seasons', href: '#/discover/seasons/2026/fall', label: 'Seasons' },
  { key: 'rankings', href: '#/discover/rankings/anime', label: 'Rankings' },
  { key: 'popular', href: '#/discover/popular', label: 'Popular' },
];

const meta = {
  title: 'Navigation/SectionNav',
  component: SectionNav,
  args: { items: fr, current: 'search', label: 'Découvrir' },
  decorators: [
    // Content width of a 360 px screen: 16 px margins on each side (`px-page`).
    (Story) => (
      <div className="w-82">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SectionNav>;

export default meta;

type Story = StoryObj<typeof meta>;

const fitsOnOneLine = async (canvasElement: HTMLElement) => {
  const nav = within(canvasElement).getByRole('navigation');
  await expect(nav.scrollWidth).toBeLessThanOrEqual(nav.clientWidth);
  const tops = within(nav)
    .getAllByRole('link')
    .map((link) => link.getBoundingClientRect().top);
  await expect(new Set(tops).size).toBe(1);
};

/** On the search page. The four links fit on one line at 360 px, in French. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    await fitsOnOneLine(canvasElement);
  },
};

export const SeasonsActive: Story = { args: { current: 'seasons' } };

export const RankingsActive: Story = { args: { current: 'rankings' } };

export const PopularActive: Story = { args: { current: 'popular' } };

export const Light: Story = {
  globals: { theme: 'light' },
  args: { current: 'rankings' },
};

/** The four links fit on one line at 360 px, in English. */
export const English: Story = {
  args: { items: en, label: 'Discover' },
  play: async ({ canvasElement }) => {
    await fitsOnOneLine(canvasElement);
  },
};

/** Longer labels than the width: the bar scrolls, not the page. */
export const Overflowing: Story = {
  args: {
    items: fr.map((item) => ({ ...item, label: `${item.label} et davantage` })),
    current: 'seasons',
  },
  play: async ({ canvasElement }) => {
    const nav = within(canvasElement).getByRole('navigation');
    await expect(nav.scrollWidth).toBeGreaterThan(nav.clientWidth);
    const page = canvasElement.ownerDocument.documentElement;
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  },
};

/** A choice inside a page. */
export const Segmented: Story = {
  args: {
    variant: 'segmented',
    label: 'Type de média',
    current: 'anime',
    items: [
      { key: 'anime', href: '#/discover/rankings/anime', label: 'Anime' },
      { key: 'manga', href: '#/discover/rankings/manga', label: 'Manga' },
    ],
  },
};

export const SegmentedLight: Story = { ...Segmented, globals: { theme: 'light' } };

export const Keyboard: Story = {
  args: { current: 'rankings' },
  play: async ({ canvasElement }) => {
    const nav = within(canvasElement).getByRole('navigation', { name: 'Découvrir' });
    await expect(within(nav).getByRole('link', { current: 'page' })).toHaveTextContent(
      'Classements',
    );
    for (const link of within(nav).getAllByRole('link')) {
      await userEvent.tab();
      await expect(link).toHaveFocus();
      const { width, height } = link.getBoundingClientRect();
      await expect(Math.min(width, height)).toBeGreaterThanOrEqual(40);
    }
  },
};
