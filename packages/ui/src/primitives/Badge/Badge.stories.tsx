import type { Meta, StoryObj } from '@storybook/react-vite';
import { Star } from 'lucide-react';

import { Badge } from './Badge.js';

const meta = {
  title: 'Primitives/Badge',
  component: Badge,
  args: { children: 'Nouveau' },
} satisfies Meta<typeof Badge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Secondary: Story = { args: { variant: 'secondary', children: 'TV · 24 ép.' } };

export const Outline: Story = { args: { variant: 'outline', children: 'Hiver 2026' } };

export const Destructive: Story = { args: { variant: 'destructive', children: 'Erreur' } };

export const WithIcon: Story = {
  args: {
    variant: 'secondary',
    children: (
      <>
        <Star aria-hidden />
        8,9
      </>
    ),
  },
};

export const Light: Story = {
  globals: { theme: 'light' },
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      <Badge {...args} />
      <Badge {...args} variant="secondary" />
      <Badge {...args} variant="outline" />
      <Badge {...args} variant="destructive" />
    </div>
  ),
};
