import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { WorkCard, WorkCardSkeleton } from '../WorkCard/WorkCard.js';
import {
  berserk,
  deathNote,
  fakeCover,
  frieren,
  frStatusLabels,
  kaguya,
  titans,
} from '../works.fixtures.js';
import { WorkGrid } from './WorkGrid.js';

const works = [
  { id: 1, titles: titans, cover: fakeCover('S', 15), meta: 'TV · 2013 · 25 ép.' },
  { id: 2, titles: kaguya, cover: fakeCover('K', 330), meta: 'TV · 2022 · 13 ép.' },
  { id: 3, titles: deathNote, cover: null, meta: 'TV · 2006 · 37 ép.' },
  { id: 4, titles: frieren, cover: fakeCover('F', 150), meta: 'TV · 2023 · 28 ép.' },
  { id: 5, titles: berserk, cover: fakeCover('B', 0), meta: 'Manga · 1989' },
  { id: 6, titles: titans, cover: fakeCover('A', 220), meta: 'Film · 2015' },
];

function Cards() {
  return (
    <WorkGrid>
      {works.map((work) => (
        <WorkCard
          key={work.id}
          titles={work.titles}
          locale="fr"
          mediaType="anime"
          coverUrl={work.cover}
          meta={work.meta}
          open={{ href: `#work/${String(work.id)}` }}
          {...(work.id === 1
            ? {
                entry: { status: 'current', progress: 12, total: 25, statusLabels: frStatusLabels },
              }
            : {})}
        />
      ))}
    </WorkGrid>
  );
}

const meta = {
  title: 'Works/WorkGrid',
  component: WorkGrid,
  render: () => <Cards />,
} satisfies Meta<typeof WorkGrid>;

export default meta;

type Story = StoryObj<typeof meta>;

const columnCount = (grid: HTMLElement): number =>
  getComputedStyle(grid).gridTemplateColumns.split(' ').length;

const gridIn = (root: HTMLElement): HTMLElement => {
  const grid = root.querySelector<HTMLElement>('[data-slot="work-grid"]');
  if (grid === null) throw new Error('grid missing');
  return grid;
};

const desktop = { viewport: { value: '100pct-100pct' } } as const;

/** Three columns at 360 px: below md a card is at least `cover-min-sm` (100 px) wide. */
export const Default: Story = {
  name: '[UI-05] three columns at 360 px',
  play: async ({ canvasElement }) => {
    await expect(columnCount(gridIn(canvasElement))).toBe(3);
  },
};

export const Loading: Story = {
  render: () => (
    <WorkGrid aria-busy="true">
      {[1, 2, 3, 4].map((key) => (
        <WorkCardSkeleton key={key} />
      ))}
    </WorkGrid>
  ),
};

export const Light: Story = { globals: { theme: 'light' } };

/** Wide screen: a card is at least `cover-min` (160 px) wide. */
export const Desktop: Story = { globals: desktop };

export const ColumnsGrow: Story = {
  name: '[UI-05] grid adds columns as width grows',
  globals: desktop,
  render: () => (
    // Clipped, not scrolled: the widths below may exceed the viewport.
    <div className="overflow-hidden">
      <div data-testid="frame">
        <Cards />
      </div>
    </div>
  ),
  play: async ({ canvas }) => {
    const frame = canvas.getByTestId('frame');
    const grid = gridIn(frame);
    // From md: cover-min 160 px, gap 16 px, so n columns from 176 n − 16 px.
    const expected: readonly (readonly [number, number])[] = [
      [160, 1],
      [340, 2],
      [700, 4],
      [1200, 6],
      [1720, 9],
      // Capped at content-max (2000 px): no more columns past it.
      [2600, 11],
    ];
    for (const [width, columns] of expected) {
      frame.style.width = `${String(width)}px`;
      await expect(columnCount(grid)).toBe(columns);
    }
    await expect(grid.getBoundingClientRect().width).toBe(2000);
  },
};
