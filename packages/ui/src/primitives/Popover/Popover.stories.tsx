import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../Button/Button.js';
import { Input } from '../Input/Input.js';
import { Popover, PopoverContent, PopoverTrigger } from './Popover.js';

const meta: Meta<typeof Popover> = {
  title: 'Primitives/Popover',
  component: Popover,
  render: (args) => (
    <Popover {...args}>
      <PopoverTrigger asChild>
        <Button variant="secondary">Date de début</Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Date de début" className="flex flex-col gap-2">
        <label htmlFor="popover-start" className="text-small text-text-muted">
          Commencé le
        </label>
        <Input id="popover-start" type="date" defaultValue="2026-10-01" />
      </PopoverContent>
    </Popover>
  ),
};

export default meta;

type Story = StoryObj<typeof Popover>;

/** Closed: only the trigger shows. */
export const Default: Story = {};

export const Open: Story = { args: { defaultOpen: true } };

export const Light: Story = { args: { defaultOpen: true }, globals: { theme: 'light' } };

/** Keyboard: Enter opens and moves the focus inside, Escape closes and gives it back. */
export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', { name: 'Date de début' });
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Date de début' });
    await waitFor(() => expect(within(dialog).getByLabelText('Commencé le')).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
