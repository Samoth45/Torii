import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../Button/Button.js';
import { Input } from '../Input/Input.js';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './Sheet.js';
import type { SheetContentProps } from './Sheet.js';

type Args = { side: SheetContentProps['side']; open?: boolean };

const meta = {
  title: 'Primitives/Sheet',
  args: { side: 'right' },
  render: ({ side, open }) => (
    <Sheet {...(open === undefined ? {} : { defaultOpen: open })}>
      <SheetTrigger asChild>
        <Button variant="secondary">Modifier l’entrée</Button>
      </SheetTrigger>
      <SheetContent side={side} closeLabel="Fermer">
        <SheetHeader>
          <SheetTitle>Frieren</SheetTitle>
          <SheetDescription>Sousou no Frieren</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-2 px-4">
          <label htmlFor="sheet-progress" className="text-small text-text-muted">
            Épisodes vus
          </label>
          <Input id="sheet-progress" type="number" defaultValue={12} />
        </div>
        <SheetFooter>
          <Button>Enregistrer</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Closed: only the trigger shows. */
export const Default: Story = {};

/** Desktop side panel (UI-07), `panel-width` wide from md. */
export const Right: Story = { args: { open: true } };

/** Mobile sheet rising from the bottom. */
export const Bottom: Story = { args: { open: true, side: 'bottom' } };

export const Left: Story = { args: { open: true, side: 'left' } };

export const Light: Story = { args: { open: true }, globals: { theme: 'light' } };

/** Keyboard: Enter opens, Escape closes and gives the focus back to the trigger (UI-07 CA2). */
export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', { name: 'Modifier l’entrée' });
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    const sheet = await screen.findByRole('dialog', { name: 'Frieren' });
    await waitFor(() => expect(sheet).toContainElement(document.activeElement as HTMLElement));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
