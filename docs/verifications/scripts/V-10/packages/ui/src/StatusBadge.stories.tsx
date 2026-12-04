import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { StatusBadge } from './StatusBadge';

const meta = {
  title: 'Lists/StatusBadge',
  component: StatusBadge,
  tags: ['autodocs'],
  args: { status: 'current', label: 'En cours' },
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('En cours')).toBeVisible();
  },
};

export const Small: Story = { args: { size: 'sm', status: 'completed', label: 'Terminé' } };
