import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { frStates } from '../states.fixtures.js';
import { ScreenSkeleton } from './ScreenSkeleton.js';

const meta = {
  title: 'States/ScreenSkeleton',
  component: ScreenSkeleton,
  args: { variant: 'grid', label: frStates.loading },
} satisfies Meta<typeof ScreenSkeleton>;

export default meta;

type Story = StoryObj<typeof meta>;

const desktop = { viewport: { value: '100pct-100pct' } } as const;

/** Découvrir, saisons, classements: a grid of cards. */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const GridDesktop: Story = { globals: desktop };

/** A home row of covers. */
export const Row: Story = { args: { variant: 'row' } };

/** Ma liste: a short list of rows. */
export const Rows: Story = { args: { variant: 'rows' } };

/** Stats: tiles. */
export const Tiles: Story = { args: { variant: 'tiles' } };

export const TilesDesktop: Story = { globals: desktop, args: { variant: 'tiles' } };

/** Work page: header, then blocks. */
export const Detail: Story = { args: { variant: 'detail' } };

export const DetailDesktop: Story = { globals: desktop, args: { variant: 'detail' } };

export const DetailLight: Story = { globals: { theme: 'light' }, args: { variant: 'detail' } };

export const Announced: Story = {
  name: '[UI-11] screen skeleton announces loading',
  args: { variant: 'rows', count: 3 },
  play: async ({ canvasElement }) => {
    const status = within(canvasElement).getByRole('status');
    // The placeholders are hidden: only the translated label is read.
    await expect(status).toHaveTextContent(frStates.loading);
    await expect(status.querySelectorAll('[data-slot="work-row-skeleton"]')).toHaveLength(3);
    await expect(within(status).queryByRole('list')).not.toBeInTheDocument();
  },
};
