import type { Meta, StoryObj } from '@storybook/react-vite';
import { Plus, Trash2 } from 'lucide-react';
import { expect, fn, userEvent, within } from 'storybook/test';

import { Button } from './Button.js';

const meta = {
  title: 'Primitives/Button',
  component: Button,
  args: { children: 'Ajouter à ma liste', onClick: fn() },
} satisfies Meta<typeof Button>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Principal: one main action per area. */
export const Default: Story = {};

export const Secondary: Story = { args: { variant: 'secondary', children: 'Importer depuis MAL' } };

/** Discret: cancel, toolbar actions. */
export const Ghost: Story = { args: { variant: 'ghost', children: 'Annuler' } };

/** Danger: destructive actions, always confirmed. */
export const Destructive: Story = {
  args: { variant: 'destructive', children: 'Supprimer mon compte' },
};

/** 28 px, in cards and rows. The hit area stays 40 px on mobile. */
export const Small: Story = { args: { size: 'sm', variant: 'secondary', children: '+1' } };

export const WithIcon: Story = {
  args: {
    children: (
      <>
        <Plus aria-hidden />
        Ajouter à ma liste
      </>
    ),
  },
};

/** Icon only: the accessible name comes from `aria-label`. */
export const IconOnly: Story = {
  args: {
    variant: 'ghost',
    size: 'icon',
    'aria-label': 'Supprimer',
    children: <Trash2 aria-hidden />,
  },
};

/** Loading: a spinner in place of the icon, the button is disabled. */
export const Loading: Story = {
  args: {
    loading: true,
    children: (
      <>
        <Plus aria-hidden />
        Enregistrer
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button')).toBeDisabled();
  },
};

export const Disabled: Story = { args: { disabled: true } };

/** A link styled as a button. */
export const AsLink: Story = {
  args: { asChild: true, variant: 'secondary', children: <a href="#discover">Découvrir</a> },
};

export const Light: Story = {
  globals: { theme: 'light' },
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      <Button {...args} />
      <Button {...args} variant="secondary" />
      <Button {...args} variant="ghost" />
      <Button {...args} variant="destructive" />
    </div>
  ),
};

/** Keyboard: Tab focuses, Enter and Space activate. */
export const Keyboard: Story = {
  play: async ({ args, canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Ajouter à ma liste' });
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    await expect(args.onClick).toHaveBeenCalledTimes(2);
  },
};
