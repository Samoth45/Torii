import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

import {
  brokenCover,
  deathNote,
  fakeCover,
  frStatusLabels,
  kaguya,
  titans,
} from '../works.fixtures.js';
import { WorkCard, WorkCardSkeleton } from './WorkCard.js';

const meta = {
  title: 'Works/WorkCard',
  component: WorkCard,
  args: {
    titles: titans,
    locale: 'fr',
    mediaType: 'anime',
    coverUrl: fakeCover('S', 15),
    meta: 'TV · 2013 · 25 ép.',
    open: { href: '#anime/16498' },
  },
  decorators: [
    (Story) => (
      <div className="w-40">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Long title: two lines, ellipsis. */
export const LongTitle: Story = {
  args: { titles: kaguya, coverUrl: fakeCover('K', 330), meta: 'TV · 2022 · 13 ép.' },
};

/** No image, and a single title (default identical). */
export const NoImage: Story = {
  args: { titles: deathNote, coverUrl: null, meta: 'TV · 2006 · 37 ép.' },
};

/** The image fails to load. */
export const BrokenImage: Story = { args: { coverUrl: brokenCover } };

const inList = {
  meta: '12 / 25 ép. · TV · 2013',
  entry: { status: 'current', progress: 12, total: 25, statusLabels: frStatusLabels },
  increment: { onIncrement: fn(), label: 'Épisode suivant' },
} as const;

/** In the user's list, in progress: badge, progress bar, +1. */
export const InList: Story = {
  args: inList,
  play: async ({ args, canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: '+1 Épisode suivant' }));
    await expect(args.increment?.onIncrement).toHaveBeenCalledOnce();
    await expect(canvas.getByRole('link', { name: "L'Attaque des Titans" })).toBeVisible();
  },
};

/** Manga in the list, unknown total: no bar. */
export const UnknownTotal: Story = {
  args: {
    mediaType: 'manga',
    titles: { defaultTitle: 'Berserk' },
    coverUrl: null,
    meta: 'ch. 214 / ? · Manga · 1989',
    entry: { status: 'paused', progress: 214, total: null, statusLabels: frStatusLabels },
  },
};

/** In « Ma liste »: the card opens the edit panel. */
export const OpensPanel: Story = {
  args: { open: { onOpen: fn() } },
  play: async ({ args, canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: "L'Attaque des Titans" }));
    if (args.open !== undefined && 'onOpen' in args.open) {
      await expect(args.open.onOpen).toHaveBeenCalledOnce();
    }
  },
};

/** In a ranking: the place on the cover. */
export const Ranked: Story = { args: { rank: '1', meta: '9,10 / 10, Série TV, 2013' } };

export const RankedLight: Story = { ...Ranked, globals: { theme: 'light' } };

/** Loading. */
export const Loading: Story = { render: () => <WorkCardSkeleton /> };

export const Light: Story = {
  globals: { theme: 'light' },
  args: inList,
};
