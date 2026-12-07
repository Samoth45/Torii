// Checks shared by every primitive (T-204): keyboard focus ring (NFR-A11Y-01), roles and
// accessible names (NFR-A11Y-03), 40 px touch targets on mobile (design system).
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Plus } from 'lucide-react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { Badge } from './Badge/Badge.js';
import { Button } from './Button/Button.js';
import { Combobox } from './Combobox/Combobox.js';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from './Dialog/Dialog.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './DropdownMenu/DropdownMenu.js';
import { Input } from './Input/Input.js';
import { Progress } from './Progress/Progress.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './Select/Select.js';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from './Sheet/Sheet.js';
import { Skeleton } from './Skeleton/Skeleton.js';
import { Switch } from './Switch/Switch.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './Tabs/Tabs.js';
import { Textarea } from './Textarea/Textarea.js';
import { Tooltip, TooltipContent, TooltipTrigger } from './Tooltip/Tooltip.js';

const noop = () => undefined;

/** Every interactive primitive, in tab order. */
function AllPrimitives() {
  return (
    <div className="flex flex-col items-start gap-4">
      <Button>Ajouter à ma liste</Button>
      <Button variant="secondary" size="sm">
        +1
      </Button>
      <Button variant="ghost" size="icon" aria-label="Ajouter">
        <Plus aria-hidden />
      </Button>
      <Input aria-label="Rechercher" />
      <Textarea aria-label="Commentaire" />
      <Select defaultValue="current">
        <SelectTrigger aria-label="Statut" className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="current">En cours</SelectItem>
          <SelectItem value="completed">Terminé</SelectItem>
        </SelectContent>
      </Select>
      <Combobox
        aria-label="Pays"
        options={[{ value: 'FR', label: 'France' }]}
        value="FR"
        onValueChange={noop}
        labels={{ placeholder: 'Choisir', search: 'Rechercher un pays', empty: 'Aucun pays' }}
        className="w-48"
      />
      <Switch aria-label="Masquer le contenu adulte" />
      <Tabs defaultValue="anime">
        <TabsList aria-label="Type d’œuvre">
          <TabsTrigger value="anime">Anime</TabsTrigger>
          <TabsTrigger value="manga">Manga</TabsTrigger>
        </TabsList>
        <TabsContent value="anime">Anime en cours</TabsContent>
        <TabsContent value="manga">Manga en cours</TabsContent>
      </Tabs>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary">Actions</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Exporter</DropdownMenuItem>
          <DropdownMenuItem>Réglages</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost">Synchroniser</Button>
        </TooltipTrigger>
        <TooltipContent>À jour</TooltipContent>
      </Tooltip>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="destructive">Supprimer</Button>
        </DialogTrigger>
        <DialogContent closeLabel="Fermer">
          <DialogTitle>Supprimer ton compte ?</DialogTitle>
        </DialogContent>
      </Dialog>
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="secondary">Modifier</Button>
        </SheetTrigger>
        <SheetContent closeLabel="Fermer le panneau">
          <SheetTitle>Frieren</SheetTitle>
        </SheetContent>
      </Sheet>
      <Badge variant="secondary">TV</Badge>
      <Progress value={12} max={24} aria-label="Épisodes vus" />
      <Skeleton className="h-4 w-32" />
    </div>
  );
}

const meta = {
  title: 'Primitives/Accessibility',
  component: AllPrimitives,
} satisfies Meta<typeof AllPrimitives>;

export default meta;

type Story = StoryObj<typeof meta>;

/** The `focus-ring` color as the browser resolves it, to compare with computed outlines. */
const focusRingColor = (): string => {
  const probe = document.createElement('span');
  probe.style.color = 'var(--focus-ring)';
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
};

const expectFocusRing = async (element: Element, color: string) => {
  await expect(element).toHaveFocus();
  const style = getComputedStyle(element);
  await expect({
    name: element.getAttribute('aria-label') ?? element.textContent,
    style: style.outlineStyle,
    width: style.outlineWidth,
    color: style.outlineColor,
  }).toEqual({
    name: element.getAttribute('aria-label') ?? element.textContent,
    style: 'solid',
    width: '2px',
    color,
  });
};

/** Escape closes the open popup; Radix hides the rest of the page until it is gone. */
const closeWithEscape = async (role: 'dialog' | 'listbox' | 'menu') => {
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole(role)).not.toBeInTheDocument());
};

/** Tab reaches every interactive primitive, each shows the 2 px `focus-ring` outline. */
export const FocusRing: Story = {
  name: '[NFR-A11Y-01] interactive primitives have a visible focus ring',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const color = focusRingColor();
    const tabOrder = [
      canvas.getByRole('button', { name: 'Ajouter à ma liste' }),
      canvas.getByRole('button', { name: '+1' }),
      canvas.getByRole('button', { name: 'Ajouter' }),
      canvas.getByRole('textbox', { name: 'Rechercher' }),
      canvas.getByRole('textbox', { name: 'Commentaire' }),
      canvas.getByRole('combobox', { name: 'Statut' }),
      canvas.getByRole('combobox', { name: 'Pays' }),
      canvas.getByRole('switch', { name: 'Masquer le contenu adulte' }),
      canvas.getByRole('tab', { name: 'Anime' }),
      canvas.getByRole('tabpanel', { name: 'Anime' }),
      canvas.getByRole('button', { name: 'Actions' }),
      canvas.getByRole('button', { name: 'Synchroniser' }),
      canvas.getByRole('button', { name: 'Supprimer' }),
      canvas.getByRole('button', { name: 'Modifier' }),
    ];
    for (const element of tabOrder) {
      await userEvent.tab();
      await expectFocusRing(element, color);
    }

    // Inside a menu the focus moves item by item: the highlighted item shows the ring too.
    await userEvent.tab({ shift: true });
    await userEvent.tab({ shift: true });
    await userEvent.tab({ shift: true });
    await userEvent.keyboard('{Enter}');
    const menu = await screen.findByRole('menu');
    const first = within(menu).getByRole('menuitem', { name: 'Exporter' });
    await waitFor(() => expect(first).toHaveFocus());
    await expectFocusRing(first, color);
    await closeWithEscape('menu');

    // The close button of a dialog.
    const remove = canvas.getByRole('button', { name: 'Supprimer' });
    remove.focus();
    await userEvent.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Supprimer ton compte ?' });
    const close = within(dialog).getByRole('button', { name: 'Fermer' });
    await waitFor(() => expect(close).toHaveFocus());
    await expectFocusRing(close, color);
    await closeWithEscape('dialog');
  },
};

/** Each primitive is announced with its role and its accessible name. */
export const NamesAndRoles: Story = {
  name: '[NFR-A11Y-03] primitives expose accessible names and roles',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Ajouter' })).toBeInTheDocument();
    await expect(canvas.getByRole('textbox', { name: 'Rechercher' })).toBeInTheDocument();
    await expect(canvas.getByRole('textbox', { name: 'Commentaire' })).toBeInTheDocument();

    const status = canvas.getByRole('combobox', { name: 'Statut' });
    await expect(status).toHaveAttribute('aria-expanded', 'false');
    await expect(status).toHaveTextContent('En cours');

    const country = canvas.getByRole('combobox', { name: 'Pays' });
    await expect(country).toHaveAttribute('aria-expanded', 'false');
    await expect(country).toHaveTextContent('France');

    const adult = canvas.getByRole('switch', { name: 'Masquer le contenu adulte' });
    await expect(adult).not.toBeChecked();

    const actions = canvas.getByRole('button', { name: 'Actions' });
    const remove = canvas.getByRole('button', { name: 'Supprimer' });
    const edit = canvas.getByRole('button', { name: 'Modifier' });

    const tablist = canvas.getByRole('tablist', { name: 'Type d’œuvre' });
    await expect(within(tablist).getByRole('tab', { name: 'Anime' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(within(tablist).getByRole('tab', { name: 'Manga' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    await expect(canvas.getByRole('tabpanel', { name: 'Anime' })).toBeInTheDocument();

    const progress = canvas.getByRole('progressbar', { name: 'Épisodes vus' });
    await expect(progress).toHaveAttribute('aria-valuenow', '12');
    await expect(progress).toHaveAttribute('aria-valuemax', '24');

    // A loading placeholder is not announced.
    await expect(canvasElement.querySelector('[data-slot=skeleton]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );

    // Popup triggers announce what they open.
    await expect(actions).toHaveAttribute('aria-haspopup', 'menu');
    await expect(remove).toHaveAttribute('aria-haspopup', 'dialog');

    // Opened, the list, the menu and the dialogs are named by their trigger or title.
    await userEvent.click(status);
    const listbox = await screen.findByRole('listbox');
    await expect(within(listbox).getByRole('option', { name: 'En cours' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await closeWithEscape('listbox');

    await userEvent.click(actions);
    const menu = await screen.findByRole('menu', { name: 'Actions' });
    await expect(within(menu).getAllByRole('menuitem')).toHaveLength(2);
    await closeWithEscape('menu');

    await userEvent.click(country);
    // Popups fade in from opacity 0: wait for the end of the animation.
    const search = await screen.findByRole('combobox', { name: 'Rechercher un pays' });
    await waitFor(() => expect(search).toBeVisible());
    await expect(screen.getByRole('option', { name: 'France' })).toBeInTheDocument();
    await closeWithEscape('dialog');

    await userEvent.click(edit);
    const sheet = await screen.findByRole('dialog', { name: 'Frieren' });
    const closeSheet = within(sheet).getByRole('button', { name: 'Fermer le panneau' });
    await waitFor(() => expect(closeSheet).toBeVisible());
    await closeWithEscape('dialog');
  },
};

/** Below md, the small controls keep a hit area of at least 40 × 40 px. */
export const TouchTargets: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const controls = [
      canvas.getByRole('button', { name: '+1' }),
      canvas.getByRole('button', { name: 'Ajouter' }),
      canvas.getByRole('switch', { name: 'Masquer le contenu adulte' }),
      canvas.getByRole('tab', { name: 'Anime' }),
    ];
    for (const control of controls) {
      const box = control.getBoundingClientRect();
      const hit = getComputedStyle(control, '::after');
      await expect(Math.max(box.height, Number.parseFloat(hit.height))).toBeGreaterThanOrEqual(40);
      await expect(Math.max(box.width, Number.parseFloat(hit.width))).toBeGreaterThanOrEqual(40);
    }
    for (const field of [
      canvas.getByRole('textbox', { name: 'Rechercher' }),
      canvas.getByRole('combobox', { name: 'Statut' }),
      canvas.getByRole('combobox', { name: 'Pays' }),
    ]) {
      await expect(field.getBoundingClientRect().height).toBeGreaterThanOrEqual(40);
    }
  },
};
