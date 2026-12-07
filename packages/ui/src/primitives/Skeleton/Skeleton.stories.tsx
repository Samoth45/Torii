import type { Meta, StoryObj } from '@storybook/react-vite';

import { Skeleton } from './Skeleton.js';

const meta = {
  title: 'Primitives/Skeleton',
  component: Skeleton,
  args: { className: 'h-5 w-48' },
} satisfies Meta<typeof Skeleton>;

export default meta;

type Story = StoryObj<typeof meta>;

/** A line of text. */
export const Default: Story = {};

/** A work card: 2:3 cover and two lines of title. */
export const Card: Story = {
  render: () => (
    <div className="flex w-40 flex-col gap-2">
      <Skeleton className="aspect-(--cover-ratio) w-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  ),
};

export const Light: Story = { globals: { theme: 'light' } };
