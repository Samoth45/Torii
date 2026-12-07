import type { Meta, StoryObj } from '@storybook/react-vite';
import { RefreshCw } from 'lucide-react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../Button/Button.js';
import { Tooltip, TooltipContent, TooltipTrigger } from './Tooltip.js';

const meta: Meta<typeof Tooltip> = {
  title: 'Primitives/Tooltip',
  component: Tooltip,
  render: (args) => (
    <div className="p-12">
      <Tooltip {...args}>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Synchroniser">
            <RefreshCw aria-hidden />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Dernière synchronisation il y a 2 min</TooltipContent>
      </Tooltip>
    </div>
  ),
};

export default meta;

type Story = StoryObj<typeof Tooltip>;

/** Hidden until hover or focus. */
export const Default: Story = {};

export const Open: Story = { args: { defaultOpen: true } };

export const Light: Story = { args: { defaultOpen: true }, globals: { theme: 'light' } };

/** Keyboard: focus shows the tooltip as the button's description, Escape hides it. */
export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', { name: 'Synchroniser' });
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Dernière synchronisation il y a 2 min',
    );
    await expect(trigger).toHaveAccessibleDescription('Dernière synchronisation il y a 2 min');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
  },
};
