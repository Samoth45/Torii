import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { Progress } from './Progress.js';

const meta = {
  title: 'Primitives/Progress',
  component: Progress,
  args: { value: 12, max: 24, 'aria-label': 'Épisodes vus', className: 'w-56' },
} satisfies Meta<typeof Progress>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 12 of 24 episodes. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement).getByRole('progressbar', { name: 'Épisodes vus' });
    await expect(bar).toHaveAttribute('aria-valuenow', '12');
    await expect(bar).toHaveAttribute('aria-valuemax', '24');
  },
};

export const Empty: Story = { args: { value: 0 } };

export const Complete: Story = { args: { value: 24 } };

/** Unknown total (ongoing series): indeterminate. */
export const Indeterminate: Story = { args: { value: null } };

export const Light: Story = { globals: { theme: 'light' } };
