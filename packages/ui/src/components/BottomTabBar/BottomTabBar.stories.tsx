import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { frNavItems, frNavLabel } from '../navigation.fixtures.js';
import { BottomTabBar } from './BottomTabBar.js';

const meta = {
  title: 'Navigation/BottomTabBar',
  component: BottomTabBar,
  args: { items: frNavItems, current: 'home', label: frNavLabel },
} satisfies Meta<typeof BottomTabBar>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Mobile (360 px), on the home page. */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

/** On « Ma liste ». */
export const ListActive: Story = { args: { current: 'list' } };

/** On a page outside the main navigation (a work page): no active tab. */
export const NoneActive: Story = { args: { current: undefined } };

export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const nav = within(canvasElement).getByRole('navigation', { name: frNavLabel });
    const links = within(nav).getAllByRole('link');
    await expect(links.map((link) => link.textContent)).toEqual(frNavItems.map((i) => i.label));
    await expect(within(nav).getByRole('link', { current: 'page' })).toHaveTextContent('Accueil');
    for (const link of links) {
      await userEvent.tab();
      await expect(link).toHaveFocus();
      // Each tab is a quarter of the width: a touch target of at least 40 px.
      const { width, height } = link.getBoundingClientRect();
      await expect(Math.min(width, height)).toBeGreaterThanOrEqual(40);
    }
  },
};
