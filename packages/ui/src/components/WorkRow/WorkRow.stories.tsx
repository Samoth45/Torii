import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { berserk, fakeCover, frieren, frStatusLabels, kaguya, titans } from '../works.fixtures.js';
import { WorkRow, WorkRowList, WorkRowSkeleton } from './WorkRow.js';
import type { WorkRowListColumns } from './WorkRow.js';

const columns: WorkRowListColumns = {
  title: 'Titre',
  status: 'Statut',
  score: 'Note',
  progress: 'Progression',
};

const meta = {
  title: 'Works/WorkRow',
  component: WorkRow,
  args: {
    titles: titans,
    locale: 'fr',
    mediaType: 'anime',
    coverUrl: fakeCover('S', 15),
    status: 'current',
    statusLabels: frStatusLabels,
    scoreLabel: '8,5',
    progressLabel: '12 / 25',
    increment: { onIncrement: fn(), label: 'Épisode suivant' },
    open: { onOpen: fn() },
  },
  render: (args) => (
    <WorkRowList label="Ma liste" columns={columns}>
      <WorkRow {...args} />
    </WorkRowList>
  ),
} satisfies Meta<typeof WorkRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Open in the side panel. */
export const Selected: Story = { args: { selected: true } };

/** No +1 (completed), no score. */
export const Completed: Story = {
  args: {
    titles: frieren,
    status: 'completed',
    scoreLabel: '—',
    progressLabel: '28 / 28',
    coverUrl: fakeCover('F', 150),
    increment: undefined,
  },
};

/** Manga with an unknown total, no image, default title alone. */
export const UnknownTotal: Story = {
  args: {
    titles: berserk,
    mediaType: 'manga',
    status: 'paused',
    coverUrl: null,
    progressLabel: 'ch. 214 / ?',
  },
};

export const LongTitle: Story = { args: { titles: kaguya, locale: 'en' } };

export const Repeating: Story = { args: { status: 'repeating' } };

export const Loading: Story = {
  render: () => (
    <WorkRowList label="Ma liste" aria-busy="true">
      <WorkRowSkeleton />
      <WorkRowSkeleton />
      <WorkRowSkeleton />
    </WorkRowList>
  ),
};

export const Light: Story = { globals: { theme: 'light' }, args: { selected: true } };

export const CompactList: Story = {
  name: '[UI-08] work row renders the compact layout',
  args: { increment: { onIncrement: fn(), label: 'Épisode suivant' } },
  render: (args) => (
    <WorkRowList label="Ma liste" columns={columns}>
      <WorkRow {...args} selected />
      <WorkRow
        {...args}
        titles={frieren}
        status="completed"
        scoreLabel="9"
        progressLabel="28 / 28"
        increment={undefined}
      />
      <WorkRow
        {...args}
        titles={berserk}
        mediaType="manga"
        status="paused"
        coverUrl={null}
        scoreLabel="—"
        progressLabel="ch. 214 / ?"
        increment={undefined}
      />
    </WorkRowList>
  ),
  play: async ({ args, canvas }) => {
    const list = canvas.getByRole('list', { name: 'Ma liste' });
    const rows = within(list).getAllByRole('listitem');
    await expect(rows).toHaveLength(3);
    for (const row of rows) {
      // Compact: a 32 px thumbnail, titles on one line each, and at 360 px at most three short
      // lines (titles, then status and score), far below a card (a 240 px cover alone).
      const thumb = row.querySelector<HTMLElement>('[data-slot="cover-image"]');
      await expect(thumb?.getBoundingClientRect().width).toBe(32);
      await expect(row.getBoundingClientRect().height).toBeLessThanOrEqual(80);
      for (const title of row.querySelectorAll<HTMLElement>('[data-slot^="work-title-"]')) {
        await expect(getComputedStyle(title).whiteSpace).toBe('nowrap');
      }
    }
    // Status label, score and progress of each row (status under the title at 360 px).
    const [first, , third] = rows;
    if (first === undefined || third === undefined) throw new Error('rows missing');
    await expect(within(first).getByText('En cours')).toBeVisible();
    await expect(within(first).getByText('8,5')).toBeVisible();
    await expect(within(third).getByText('ch. 214 / ?')).toBeVisible();
    // Row open in the side panel.
    await expect(first).toHaveAttribute('data-selected');
    await expect(
      within(first).getByRole('button', { name: "L'Attaque des Titans" }),
    ).toHaveAttribute('aria-current', 'true');
    // +1 only where given, and it does not open the row.
    await expect(within(list).getAllByRole('button', { name: '+1 Épisode suivant' })).toHaveLength(
      1,
    );
    await userEvent.click(within(first).getByRole('button', { name: '+1 Épisode suivant' }));
    await expect(args.increment?.onIncrement).toHaveBeenCalledOnce();
    if (args.open !== undefined && 'onOpen' in args.open) {
      await expect(args.open.onOpen).not.toHaveBeenCalled();
    }
  },
};
