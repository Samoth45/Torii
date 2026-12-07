import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from './Select.js';

const statuses = [
  { value: 'current', label: 'En cours' },
  { value: 'planning', label: 'Prévu' },
  { value: 'completed', label: 'Terminé' },
  { value: 'paused', label: 'En pause' },
  { value: 'dropped', label: 'Abandonné' },
];

const meta: Meta<typeof Select> = {
  title: 'Primitives/Select',
  component: Select,
  args: { onValueChange: fn() },
  render: (args) => (
    <Select {...args}>
      <SelectTrigger aria-label="Statut" className="w-56">
        <SelectValue placeholder="Choisir un statut" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Statut</SelectLabel>
          {statuses.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectGroup>
        <SelectSeparator />
        <SelectItem value="repeating" disabled>
          En revisionnage
        </SelectItem>
      </SelectContent>
    </Select>
  ),
};

export default meta;

/**
 * Open from the first render: Radix hides the page behind the list with `aria-hidden` and traps the
 * focus inside, so the trigger cannot be reached. axe still flags the focusable trigger under
 * `aria-hidden` (`aria-hidden-focus`), only in these static open stories: the Keyboard story opens
 * and closes the list with every rule on.
 */
const openParameters = {
  a11y: { config: { rules: [{ id: 'aria-hidden-focus', enabled: false }] } },
};

type Story = StoryObj<typeof Select>;

/** No value yet: the placeholder shows. */
export const Default: Story = {};

export const WithValue: Story = { args: { defaultValue: 'completed' } };

/** Open, as the user sees the list. */
export const Open: Story = {
  args: { defaultOpen: true, defaultValue: 'current' },
  parameters: openParameters,
};

export const Disabled: Story = { args: { disabled: true, defaultValue: 'paused' } };

export const Light: Story = {
  args: { defaultOpen: true, defaultValue: 'current' },
  globals: { theme: 'light' },
  parameters: openParameters,
};

/** Keyboard: Enter opens, arrows move, Enter selects and gives the focus back to the trigger. */
export const Keyboard: Story = {
  play: async ({ args, canvasElement }) => {
    const trigger = within(canvasElement).getByRole('combobox', { name: 'Statut' });
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const listbox = await screen.findByRole('listbox');
    await waitFor(() =>
      expect(within(listbox).getByRole('option', { name: 'En cours' })).toHaveFocus(),
    );
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await expect(args.onValueChange).toHaveBeenCalledWith('planning');
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(trigger).toHaveTextContent('Prévu');
  },
};
