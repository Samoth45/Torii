import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { Logo } from './Logo.js';

const meta = {
  title: 'Brand/Logo',
  component: Logo,
  args: { variant: 'lockup' },
} satisfies Meta<typeof Logo>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Symbol + word: desktop top bar. */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

/** Symbol alone: mobile top bar. Named by the caller. */
export const Mark: Story = { args: { variant: 'mark', 'aria-label': 'Torii', role: 'img' } };

export const MarkLight: Story = {
  globals: { theme: 'light' },
  args: { variant: 'mark', 'aria-label': 'Torii', role: 'img' },
};

/** Several logos on one page keep their own cut-out (one mask each). */
export const Several: Story = {
  render: () => (
    <div className="flex gap-4">
      <Logo />
      <Logo variant="mark" role="img" aria-label="Torii" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const ids = [...canvasElement.querySelectorAll('mask')].map((mask) => mask.id);
    await expect(new Set(ids).size).toBe(2);
    await expect(within(canvasElement).getByText('Torii')).toBeVisible();
  },
};
