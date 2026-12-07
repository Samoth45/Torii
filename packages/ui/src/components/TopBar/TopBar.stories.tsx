import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { Button } from '../../primitives/Button/Button.js';
import { BottomTabBar } from '../BottomTabBar/BottomTabBar.js';
import { frHomeLabel, frNavItems, frNavLabel, frSearchLabels } from '../navigation.fixtures.js';
import { SearchField } from '../SearchField/SearchField.js';
import { SyncIndicator } from '../SyncIndicator/SyncIndicator.js';
import { ThemeToggle } from '../ThemeToggle/ThemeToggle.js';
import { TopBar } from './TopBar.js';

const search = <SearchField labels={frSearchLabels} onSearch={fn()} />;

const themeToggle = (
  <ThemeToggle
    theme="dark"
    onThemeChange={fn()}
    labels={{ toLight: 'Passer au thème clair', toDark: 'Passer au thème sombre' }}
  />
);

const signedIn = (
  <>
    <SyncIndicator
      state="synced"
      pendingCount={0}
      labels={{
        synced: 'À jour',
        pending: (count) => `Synchronisation… ${String(count)}`,
        offline: (count) => `Hors ligne · ${String(count)} en attente`,
        error: 'Erreur de sync',
      }}
    />
    {themeToggle}
  </>
);

const meta = {
  title: 'Navigation/TopBar',
  component: TopBar,
  args: {
    items: frNavItems,
    current: 'home',
    homeHref: '#/',
    homeLabel: frHomeLabel,
    navLabel: frNavLabel,
    search,
    actions: themeToggle,
  },
} satisfies Meta<typeof TopBar>;

export default meta;

type Story = StoryObj<typeof meta>;

const desktop = { viewport: { value: '100pct-100pct' } } as const;

/** Mobile (360 px): symbol alone, search icon, no navigation (it is in the BottomTabBar). */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

/** Wide screen, guest: navigation and search always visible. */
export const Desktop: Story = { globals: desktop };

export const DesktopLight: Story = { globals: { ...desktop, theme: 'light' } };

/** Wide screen, signed in: sync indicator next to the actions. */
export const DesktopSignedIn: Story = { globals: desktop, args: { actions: signedIn } };

/** Signed in, offline with pending changes. */
export const DesktopOffline: Story = {
  globals: desktop,
  args: {
    actions: (
      <SyncIndicator
        state="offline"
        pendingCount={3}
        labels={{
          synced: 'À jour',
          pending: (count) => `Synchronisation… ${String(count)}`,
          offline: (count) => `Hors ligne · ${String(count)} en attente`,
          error: 'Erreur de sync',
        }}
      />
    ),
  },
};

/** Guest with a sign-in button (comes with the account, T-503). */
export const DesktopGuestSignIn: Story = {
  globals: desktop,
  args: {
    actions: (
      <Button variant="secondary" size="sm">
        Se connecter
      </Button>
    ),
  },
};

/** On a page outside the main navigation: no active link. */
export const NoneActive: Story = { globals: desktop, args: { current: undefined } };

export const Keyboard: Story = {
  globals: desktop,
  args: { current: 'discover' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.tab();
    await expect(canvas.getByRole('link', { name: frHomeLabel })).toHaveFocus();
    const nav = canvas.getByRole('navigation', { name: frNavLabel });
    for (const item of frNavItems) {
      await userEvent.tab();
      await expect(within(nav).getByRole('link', { name: item.label })).toHaveFocus();
    }
    await expect(within(nav).getByRole('link', { current: 'page' })).toHaveTextContent('Découvrir');
    await userEvent.tab();
    await expect(canvas.getByRole('searchbox', { name: frSearchLabels.label })).toHaveFocus();
  },
};

/** The whole frame at 360 px: top bar reduced, tab bar at the bottom. */
export const MobileFrame: Story = {
  render: (args) => (
    <div className="min-h-96">
      <TopBar {...args} />
      <BottomTabBar items={frNavItems} current="home" label={frNavLabel} />
    </div>
  ),
};
