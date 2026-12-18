import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { OfficialLinks } from './OfficialLinks.js';
import type { OfficialLinkItem, OfficialLinksLabels } from './OfficialLinks.js';

const labels: OfficialLinksLabels = {
  title: 'Où lire',
  loading: 'Chargement des liens…',
  empty: 'Aucun lien officiel connu.',
  notice: 'Liens officiels saisis par la communauté MangaDex.',
};

const links: OfficialLinkItem[] = [
  {
    key: 'engtl',
    label: 'Édition anglaise officielle',
    url: 'https://www.viz.com/frieren',
    domain: 'viz.com',
  },
  {
    key: 'raw',
    label: 'Édition originale',
    url: 'https://websunday.net/rensai/frieren/',
    domain: 'websunday.net',
  },
  {
    key: 'bw',
    label: 'BookWalker',
    url: 'https://bookwalker.jp/series/228342/',
    domain: 'bookwalker.jp',
  },
  {
    key: 'amz',
    label: 'Amazon',
    url: 'https://www.amazon.co.jp/dp/B07XXXXXXX',
    domain: 'amazon.co.jp',
  },
];

const meta = {
  title: 'Works/OfficialLinks',
  component: OfficialLinks,
  args: { labels, links },
} satisfies Meta<typeof OfficialLinks>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Loading: Story = { args: { loading: true } };

/** No official link known. */
export const Empty: Story = { args: { links: [] } };

/** A long domain and name stay on one line each at 360 px. */
export const LongDomain: Story = {
  args: {
    links: [
      {
        key: 'raw',
        label: 'Édition originale officielle sur une plateforme au nom très long',
        url: 'https://manga.subdomain.very-long-publisher-name.example.co.jp/titles/123',
        domain: 'manga.subdomain.very-long-publisher-name.example.co.jp',
      },
    ],
  },
};

export const DomainShown: Story = {
  name: '[DISPO-03] each official link shows its domain',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getAllByRole('link');
    await expect(list).toHaveLength(links.length);
    for (const [index, link] of links.entries()) {
      const element = list[index];
      await expect(element).toHaveAttribute('href', link.url);
      await expect(element).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(element).toHaveAccessibleName(`${link.label} ${link.domain}`);
    }
  },
};
