import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { frCountries, frCountryLabels } from '../countries.fixtures.js';
import { CountrySelect } from './CountrySelect.js';

const meta = {
  title: 'Preferences/CountrySelect',
  component: CountrySelect,
  args: {
    countries: frCountries,
    value: 'FR',
    onValueChange: fn(),
    labels: frCountryLabels,
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <CountrySelect
        {...args}
        value={value}
        onValueChange={(country) => {
          setValue(country);
          args.onValueChange(country);
        }}
      />
    );
  },
} satisfies Meta<typeof CountrySelect>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

/** No country yet (DISPO-02): the placeholder asks for one. */
export const NoCountry: Story = { args: { value: null } };

export const Keyboard: Story = {
  args: { value: null },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole('combobox', { name: frCountryLabels.label });
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const page = within(canvasElement.ownerDocument.body);
    const search = await page.findByPlaceholderText(frCountryLabels.search);
    await userEvent.type(search, 'Belg');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(args.onValueChange).toHaveBeenCalledWith('BE'));
    await expect(trigger).toHaveTextContent('Belgique');
  },
};
