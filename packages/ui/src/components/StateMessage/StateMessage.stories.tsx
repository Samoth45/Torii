import type { Meta, StoryObj } from '@storybook/react-vite';
import { Sparkles } from 'lucide-react';
import { expect, within } from 'storybook/test';

import { Button } from '../../primitives/Button/Button.js';
import { StateMessage } from './StateMessage.js';

const meta = {
  title: 'States/StateMessage',
  component: StateMessage,
  args: {
    icon: Sparkles,
    title: 'Pas encore de recommandations',
    description: 'Noter quelques œuvres pour recevoir des suggestions.',
    action: <Button>Noter des œuvres</Button>,
  },
} satisfies Meta<typeof StateMessage>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Shared layout of EmptyState, ErrorState and OfflineState, at page size. */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

/** In a section of a screen (a home row). */
export const Inline: Story = { args: { size: 'inline', headingLevel: 3 } };

/** Title only. */
export const TitleOnly: Story = { args: { description: undefined, action: undefined } };

export const Outline: Story = {
  args: { headingLevel: 3 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const heading = canvas.getByRole('heading', {
      level: 3,
      name: 'Pas encore de recommandations',
    });
    await expect(canvas.getByRole('region', { name: heading.textContent })).toBeVisible();
  },
};
