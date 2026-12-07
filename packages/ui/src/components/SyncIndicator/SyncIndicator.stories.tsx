import type { Meta, StoryObj } from '@storybook/react-vite';
import { syncStateSchema } from '@torii/shared';
import { expect, fn, userEvent, within } from 'storybook/test';

import { SyncIndicator } from './SyncIndicator.js';
import type { SyncIndicatorLabels } from './SyncIndicator.js';

// Same texts as apps/web/messages (`sync.*`), plurals resolved by next-intl in the app.
const labels: SyncIndicatorLabels = {
  synced: 'À jour',
  pending: (count) => `Synchronisation… ${String(count)}`,
  offline: (count) => `Hors ligne · ${String(count)} en attente`,
  error: 'Erreur de sync',
};

const meta = {
  title: 'Navigation/SyncIndicator',
  component: SyncIndicator,
  args: { state: 'synced', pendingCount: 0, labels },
} satisfies Meta<typeof SyncIndicator>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Up to date. At 360 px only the dot shows, the label stays the accessible name. */
export const Default: Story = {};

/** Operations waiting in the local queue (Dexie), being sent. */
export const Pending: Story = { args: { state: 'pending', pendingCount: 3 } };

/** No network: the queue grows, nothing is lost. */
export const Offline: Story = { args: { state: 'offline', pendingCount: 5 } };

/** Error, not clickable. */
export const ErrorState: Story = { args: { state: 'error' } };

/** Error, clickable to retry or see the details. */
export const ErrorClickable: Story = {
  args: { state: 'error', onErrorClick: fn() },
  play: async ({ args, canvasElement }) => {
    await userEvent.tab();
    const button = within(canvasElement).getByRole('button', { name: labels.error });
    await expect(button).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(args.onErrorClick).toHaveBeenCalledOnce();
  },
};

/** Wide screen: the label shows next to the dot. */
function AllStates() {
  return (
    <div className="flex flex-wrap gap-3">
      {syncStateSchema.options.map((state) => (
        <SyncIndicator key={state} state={state} pendingCount={4} labels={labels} />
      ))}
    </div>
  );
}

export const AllDesktop: Story = {
  globals: { viewport: { value: '100pct-100pct' } },
  render: () => <AllStates />,
};

export const AllDesktopLight: Story = {
  globals: { theme: 'light', viewport: { value: '100pct-100pct' } },
  render: () => <AllStates />,
};

export const AllMobileLight: Story = { globals: { theme: 'light' }, render: () => <AllStates /> };

export const FourStates: Story = {
  name: '[SYNC-02] sync indicator renders the four states',
  render: () => (
    <div className="flex flex-col gap-3">
      {syncStateSchema.options.map((state) => (
        <div key={state} data-testid={state}>
          <SyncIndicator state={state} pendingCount={2} labels={labels} />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(syncStateSchema.options).toEqual(['synced', 'pending', 'offline', 'error']);
    const expected = {
      synced: 'À jour',
      pending: 'Synchronisation… 2',
      offline: 'Hors ligne · 2 en attente',
      error: 'Erreur de sync',
    } as const;
    for (const state of syncStateSchema.options) {
      const indicator = within(canvas.getByTestId(state)).getByRole('status');
      await expect(indicator).toBeVisible();
      await expect(indicator.dataset.state).toBe(state);
      // The state is given by its label, the dot is decorative (UI-02).
      await expect(indicator).toHaveTextContent(expected[state]);
      await expect(indicator.querySelectorAll('[aria-hidden="true"]')).toHaveLength(1);
    }
  },
};
