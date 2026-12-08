import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import { Combobox } from './Combobox.js';

const countries = [
  { value: 'FR', label: 'France' },
  { value: 'BE', label: 'Belgique' },
  { value: 'CA', label: 'Canada' },
  { value: 'CH', label: 'Suisse' },
  { value: 'JP', label: 'Japon' },
  { value: 'US', label: 'États-Unis' },
];

const labels = {
  placeholder: 'Choisir un pays',
  search: 'Rechercher un pays',
  empty: 'Aucun pays',
};

const meta = {
  title: 'Primitives/Combobox',
  component: Combobox,
  args: {
    options: countries,
    value: null,
    onValueChange: fn(),
    labels,
    'aria-label': 'Pays',
    className: 'w-64',
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <Combobox
        {...args}
        value={value}
        onValueChange={(next) => {
          args.onValueChange(next);
          setValue(next);
        }}
      />
    );
  },
} satisfies Meta<typeof Combobox>;

export default meta;

type Story = StoryObj<typeof meta>;

/** No value: the placeholder shows. */
export const Default: Story = {};

export const WithValue: Story = { args: { value: 'FR' } };

export const Open: Story = { args: { value: 'FR', defaultOpen: true } };

/** No option: the empty message shows. */
export const Empty: Story = { args: { options: [], defaultOpen: true } };

export const Disabled: Story = { args: { value: 'JP', disabled: true } };

export const Light: Story = {
  args: { value: 'FR', defaultOpen: true },
  globals: { theme: 'light' },
};

/** Keyboard: Enter opens on the search field, typing filters, Enter picks and gives the focus back. */
export const Keyboard: Story = {
  play: async ({ args, canvasElement }) => {
    const trigger = within(canvasElement).getByRole('combobox', { name: 'Pays' });
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const search = await screen.findByRole('combobox', { name: 'Rechercher un pays' });
    await waitFor(() => expect(search).toHaveFocus());
    await userEvent.keyboard('jap{Enter}');
    await expect(args.onValueChange).toHaveBeenLastCalledWith('JP');
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(trigger).toHaveTextContent('Japon');
  },
};
