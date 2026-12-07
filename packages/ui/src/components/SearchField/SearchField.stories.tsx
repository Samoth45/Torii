import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { Input } from '../../primitives/Input/Input.js';
import { frSearchLabels } from '../navigation.fixtures.js';
import { SearchField } from './SearchField.js';

const meta = {
  title: 'Navigation/SearchField',
  component: SearchField,
  args: { labels: frSearchLabels, onSearch: fn() },
} satisfies Meta<typeof SearchField>;

export default meta;

type Story = StoryObj<typeof meta>;

const desktop = { viewport: { value: '100pct-100pct' } } as const;

/** Mobile (360 px): an icon button that opens the full-screen field. */
export const Default: Story = {};

export const DefaultLight: Story = { globals: { theme: 'light' } };

/** Wide screen: the field is always visible, with the `/` hint. */
export const Desktop: Story = { globals: desktop };

export const DesktopLight: Story = { globals: { ...desktop, theme: 'light' } };

/** With the current query (e.g. on the search page). */
export const WithQuery: Story = { globals: desktop, args: { defaultValue: 'Frieren' } };

/** Mobile: the full-screen field, opened from the icon. */
export const MobileOpen: Story = {
  play: async ({ args, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole('button', { name: frSearchLabels.open }));
    const dialog = await body.findByRole('dialog', { name: frSearchLabels.label });
    const field = within(dialog).getByRole('searchbox', { name: frSearchLabels.label });
    await waitFor(() => expect(field).toHaveFocus());
    await userEvent.type(field, '  Berserk {Enter}');
    await expect(args.onSearch).toHaveBeenCalledWith('Berserk');
    await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());
  },
};

/** An empty query is not submitted. */
export const EmptyQuery: Story = {
  globals: desktop,
  play: async ({ args, canvasElement }) => {
    const field = within(canvasElement).getByRole('searchbox', { name: frSearchLabels.label });
    await userEvent.type(field, '   {Enter}');
    await expect(args.onSearch).not.toHaveBeenCalled();
  },
};

/** Another text field of the page, to type a slash in. */
function WithOtherField(args: Parameters<typeof SearchField>[0]) {
  return (
    <div className="flex flex-col gap-4">
      <SearchField {...args} />
      <Input aria-label="Commentaire" />
      <button type="button" className="self-start">
        Ailleurs
      </button>
    </div>
  );
}

export const SlashShortcut: Story = {
  name: '[UI-04] slash focuses search except while typing',
  globals: desktop,
  render: (args) => <WithOtherField {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const search = canvas.getByRole('searchbox', { name: frSearchLabels.label });
    const comment = canvas.getByRole('textbox', { name: 'Commentaire' });
    await expect(search).toHaveAttribute('aria-keyshortcuts', '/');

    // Outside any field: the slash focuses the search and is not typed in it.
    canvas.getByRole('button', { name: 'Ailleurs' }).focus();
    await userEvent.keyboard('/');
    await expect(search).toHaveFocus();
    await expect(search).toHaveValue('');

    // While typing in another field: the slash is typed normally (CA1).
    await userEvent.click(comment);
    await userEvent.keyboard('1/2');
    await expect(comment).toHaveFocus();
    await expect(comment).toHaveValue('1/2');

    // In the search itself too.
    await userEvent.click(search);
    await userEvent.keyboard('a/b');
    await expect(search).toHaveValue('a/b');
  },
};

export const SlashOpensOnMobile: Story = {
  name: '[UI-04] slash opens the search on mobile',
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    within(canvasElement).getByRole('button', { name: frSearchLabels.open }).focus();
    await userEvent.keyboard('/');
    const dialog = await body.findByRole('dialog', { name: frSearchLabels.label });
    const field = within(dialog).getByRole('searchbox', { name: frSearchLabels.label });
    await waitFor(() => expect(field).toHaveFocus());
    await expect(field).toHaveValue('');
    await userEvent.keyboard('{Escape}');
  },
};
