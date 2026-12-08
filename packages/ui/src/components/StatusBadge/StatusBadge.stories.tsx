import type { Meta, StoryObj } from '@storybook/react-vite';
import { statusSchema } from '@torii/shared';
import { expect, within } from 'storybook/test';

import { StatusBadge } from './StatusBadge.js';
import type { MediaType, StatusLabels } from './StatusBadge.js';

const statuses = statusSchema.options;

// Same texts as apps/web/messages (`status.anime.*`, `status.manga.*`).
const frLabels: StatusLabels = {
  anime: {
    current: 'En cours',
    completed: 'Terminé',
    paused: 'En pause',
    dropped: 'Abandonné',
    planning: 'Prévu',
    repeating: 'En revisionnage',
  },
  manga: {
    current: 'En cours',
    completed: 'Terminé',
    paused: 'En pause',
    dropped: 'Abandonné',
    planning: 'Prévu',
    repeating: 'En relecture',
  },
};

const enLabels: StatusLabels = {
  anime: {
    current: 'Watching',
    completed: 'Completed',
    paused: 'Paused',
    dropped: 'Dropped',
    planning: 'Planning',
    repeating: 'Rewatching',
  },
  manga: {
    current: 'Reading',
    completed: 'Completed',
    paused: 'Paused',
    dropped: 'Dropped',
    planning: 'Planning',
    repeating: 'Rereading',
  },
};

const meta = {
  title: 'List/StatusBadge',
  component: StatusBadge,
  args: { status: 'current', mediaType: 'anime', labels: frLabels },
} satisfies Meta<typeof StatusBadge>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Every status of one media type, in a wrapping row (360 px). */
function AllStatuses(props: {
  readonly mediaType: MediaType;
  readonly labels: StatusLabels;
  readonly variant?: 'filled' | 'bare';
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {statuses.map((status) => (
        <StatusBadge key={status} status={status} {...props} />
      ))}
    </div>
  );
}

/** Filled variant (covers, edit panel): one status. */
export const Default: Story = {};

/** « En revisionnage »: the `repeat` icon replaces the dot. */
export const Repeating: Story = { args: { status: 'repeating' } };

/** Bare variant (compact rows, tables). */
export const Bare: Story = { args: { variant: 'bare' } };

/** Dropped is grey, never red. */
export const Dropped: Story = { args: { status: 'dropped' } };

export const AllAnime: Story = {
  render: (args) => <AllStatuses mediaType="anime" labels={args.labels} />,
};

export const AllMangaBare: Story = {
  render: (args) => <AllStatuses mediaType="manga" labels={args.labels} variant="bare" />,
};

export const AllLight: Story = {
  globals: { theme: 'light' },
  render: (args) => <AllStatuses mediaType="anime" labels={args.labels} />,
};

export const AllLightBare: Story = {
  globals: { theme: 'light' },
  render: (args) => <AllStatuses mediaType="manga" labels={args.labels} variant="bare" />,
};

export const SixStatuses: Story = {
  name: '[LIST-02] six statuses are rendered with their labels',
  args: { labels: enLabels },
  render: (args) => (
    <div className="flex flex-col gap-3">
      <div data-testid="anime">
        <AllStatuses mediaType="anime" labels={args.labels} />
      </div>
      <div data-testid="manga">
        <AllStatuses mediaType="manga" labels={args.labels} />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(statuses).toHaveLength(6);
    for (const mediaType of ['anime', 'manga'] as const) {
      const badges = [
        ...canvas
          .getByTestId(mediaType)
          .querySelectorAll<HTMLElement>('[data-slot="status-badge"]'),
      ];
      await expect(badges.map((badge) => badge.dataset.status)).toEqual([...statuses]);
      await expect(badges.map((badge) => badge.textContent)).toEqual(
        statuses.map((status) => enLabels[mediaType][status]),
      );
    }
    // The label of « repeating » depends on the media type (D-19).
    await expect(within(canvas.getByTestId('anime')).getByText('Rewatching')).toBeVisible();
    await expect(within(canvas.getByTestId('manga')).getByText('Rereading')).toBeVisible();
  },
};

export const LabelNotOnlyColor: Story = {
  name: '[UI-02] status is conveyed by label not only color',
  render: (args) => <AllStatuses mediaType="anime" labels={args.labels} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const status of statuses) {
      const label = frLabels.anime[status];
      const badge = canvas.getByText(label);
      // The visible label is the badge's whole text, so its accessible text.
      await expect(badge).toBeVisible();
      await expect(badge.dataset.status).toBe(status);
      await expect(badge).toHaveTextContent(new RegExp(`^${label}$`));
      // The color mark is decorative.
      const marks = badge.querySelectorAll('[aria-hidden="true"]');
      await expect(marks).toHaveLength(1);
      // « repeating » shares the color of « current »: the icon replaces the dot.
      const mark = marks[0];
      await expect(mark?.tagName.toLowerCase()).toBe(status === 'repeating' ? 'svg' : 'span');
    }
    await expect(frLabels.anime.repeating).not.toBe(frLabels.anime.current);
  },
};
