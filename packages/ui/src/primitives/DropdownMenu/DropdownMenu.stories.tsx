import type { Meta, StoryObj } from '@storybook/react-vite';
import { Download, LogOut, MoreHorizontal, Settings } from 'lucide-react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../Button/Button.js';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from './DropdownMenu.js';

type Args = { open?: boolean; onExport: () => void };

const meta = {
  title: 'Primitives/DropdownMenu',
  args: { onExport: fn() },
  render: ({ open, onExport }) => (
    <DropdownMenu {...(open === undefined ? {} : { defaultOpen: open })}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Plus d’actions">
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Mon compte</DropdownMenuLabel>
        <DropdownMenuItem>
          <Settings aria-hidden />
          Réglages
          <DropdownMenuShortcut>,</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onExport}>
          <Download aria-hidden />
          Exporter mes listes
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked>Contenu adulte masqué</DropdownMenuCheckboxItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Densité</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup value="cards">
              <DropdownMenuRadioItem value="cards">Cartes</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="compact">Compacte</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled>Supprimer mon compte</DropdownMenuItem>
        <DropdownMenuItem variant="destructive">
          <LogOut aria-hidden />
          Se déconnecter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
} satisfies Meta<Args>;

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

type Story = StoryObj<typeof meta>;

/** Closed: only the trigger shows. */
export const Default: Story = {};

export const Open: Story = { args: { open: true }, parameters: openParameters };

export const Light: Story = {
  args: { open: true },
  globals: { theme: 'light' },
  parameters: openParameters,
};

/** Keyboard: Enter opens on the first item, arrows move, Enter runs the item and closes. */
export const Keyboard: Story = {
  play: async ({ args, canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', { name: 'Plus d’actions' });
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const menu = await screen.findByRole('menu');
    await waitFor(() =>
      expect(within(menu).getByRole('menuitem', { name: 'Réglages ,' })).toHaveFocus(),
    );
    await userEvent.keyboard('{ArrowDown}');
    await expect(within(menu).getByRole('menuitem', { name: 'Exporter mes listes' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(args.onExport).toHaveBeenCalledOnce();
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
