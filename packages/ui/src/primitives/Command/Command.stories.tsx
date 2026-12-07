import type { Meta, StoryObj } from '@storybook/react-vite';
import { Compass, Home, List } from 'lucide-react';
import { expect, fn, userEvent, within } from 'storybook/test';

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from './Command.js';

type Args = { onSelect: (value: string) => void; search?: string };

const meta = {
  title: 'Primitives/Command',
  args: { onSelect: fn() },
  render: ({ onSelect, search }) => (
    <Command label="Aller à" className="w-72 border border-border">
      <CommandInput placeholder="Aller à…" defaultValue={search} />
      <CommandList label="Pages et listes">
        <CommandEmpty>Aucun résultat</CommandEmpty>
        <CommandGroup heading="Pages">
          <CommandItem value="home" keywords={['Accueil']} onSelect={onSelect}>
            <Home aria-hidden />
            Accueil
          </CommandItem>
          <CommandItem value="discover" keywords={['Découvrir']} onSelect={onSelect}>
            <Compass aria-hidden />
            Découvrir
            <CommandShortcut>/</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Listes">
          <CommandItem value="list" keywords={['Ma liste']} onSelect={onSelect}>
            <List aria-hidden />
            Ma liste
          </CommandItem>
          <CommandItem value="stats" keywords={['Stats']} disabled>
            Stats
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** No match: the empty message shows. */
export const Empty: Story = { args: { search: 'zzz' } };

export const Light: Story = { globals: { theme: 'light' } };

/** Keyboard: typing filters, arrows move, Enter picks. */
export const Keyboard: Story = {
  play: async ({ args, canvasElement }) => {
    const input = within(canvasElement).getByRole('combobox', { name: 'Aller à' });
    await userEvent.tab();
    await expect(input).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await expect(args.onSelect).toHaveBeenLastCalledWith('discover');
    await userEvent.keyboard('liste');
    await expect(within(canvasElement).getAllByRole('option')).toHaveLength(1);
    await userEvent.keyboard('{Enter}');
    await expect(args.onSelect).toHaveBeenLastCalledWith('list');
  },
};
