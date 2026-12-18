import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { fakeCover } from '../works.fixtures.js';
import { RelationList } from './RelationList.js';
import type { RelationItem } from './RelationList.js';

const items: RelationItem[] = [
  {
    key: 'sequel',
    title: 'Frieren saison 2',
    description: 'Suite · Anime',
    href: '/anime/0b4a3d4e-5f00-4a5b-8b52-5f5f0d1f7a01',
    coverUrl: fakeCover('2', 30),
  },
  {
    key: 'adaptation',
    title: 'Sousou no Frieren',
    description: 'Adaptation · Manga',
    href: '/manga/4f8c3b0a-3d5b-4c1e-9d2a-5a6b7c8d9e0f',
    coverUrl: fakeCover('M', 200),
  },
  {
    key: 'outside',
    title: 'Frieren: Recap Special',
    description: 'Récapitulatif · Anime',
  },
];

const meta = {
  title: 'Works/RelationList',
  component: RelationList,
  args: { title: 'Œuvres liées', items },
} satisfies Meta<typeof RelationList>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Desktop: Story = { globals: { viewport: { value: '100pct-100pct' } } };

/** The dataset gives no kind of relation: the media alone. */
export const Untyped: Story = {
  args: {
    items: items.map((item) => ({ ...item, description: item.description.split(' · ')[1] ?? '' })),
  },
};

const many: RelationItem[] = Array.from({ length: 10 }, (_, index) => ({
  key: `side-${String(index)}`,
  title: `Frieren: Side Story ${String(index + 1)}`,
  description: 'Histoire parallèle · Anime',
  coverUrl: fakeCover(String(index + 1), index * 30),
}));

const showMoreLabels = {
  more: (count: number) => `Voir plus (${String(count)})`,
  less: 'Voir moins',
};

/** Over the limit (UI-12): the first 6 works and « Voir plus (4) ». */
export const Many: Story = { args: { items: many, limit: 6, showMoreLabels } };

export const ManyDesktop: Story = {
  ...Many,
  globals: { viewport: { value: '100pct-100pct' } },
};

/** No relation: nothing is rendered. */
export const Empty: Story = { args: { items: [] } };

export const Links: Story = {
  name: '[CAT-04] related work in the catalog links to its page',
  play: async ({ canvas }) => {
    const section = canvas.getByRole('region', { name: 'Œuvres liées' });
    await expect(canvas.getByRole('link', { name: 'Frieren saison 2' })).toHaveAttribute(
      'href',
      items[0]?.href,
    );
    // Outside the catalog: plain text, never a link.
    await expect(section).toHaveTextContent('Frieren: Recap Special');
    await expect(canvas.queryByRole('link', { name: 'Frieren: Recap Special' })).toBeNull();
    await expect(canvas.getAllByRole('link')).toHaveLength(2);
  },
};
