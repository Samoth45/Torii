import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { frFooterLabel, frFooterLinks } from '../navigation.fixtures.js';
import { Footer } from './Footer.js';

const meta = {
  title: 'Navigation/Footer',
  component: Footer,
  args: { links: frFooterLinks, label: frFooterLabel },
} satisfies Meta<typeof Footer>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Mobile (360 px): the links wrap. */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Desktop: Story = { globals: { viewport: { value: '100pct-100pct' } } };

export const LegalLinks: Story = {
  name: '[LEG-05] footer lists the legal pages',
  play: async ({ canvasElement }) => {
    const nav = within(canvasElement).getByRole('navigation', { name: frFooterLabel });
    for (const link of frFooterLinks) {
      const anchor = within(nav).getByRole('link', { name: link.label });
      await expect(anchor).toBeVisible();
      await expect(anchor).toHaveAttribute('href', link.href);
    }
  },
};
