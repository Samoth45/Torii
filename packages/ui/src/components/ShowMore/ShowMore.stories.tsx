import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { Badge } from '../../primitives/Badge/Badge.js';
import { ShowMoreButton, useShowMore } from './ShowMore.js';
import type { ShowMoreLabels } from './ShowMore.js';

const tags = [
  'action',
  'adventure',
  'fantasy',
  'drama',
  'magic',
  'elf',
  'travel',
  'post-apocalyptic',
  'mage',
  'demons',
  'swordplay',
  'time skip',
  'coming of age',
  'iyashikei',
  'slow life',
  'seinen',
];

const labels: ShowMoreLabels = {
  more: (count) => `Voir plus (${String(count)})`,
  less: 'Voir moins',
};

const inlineLabels: ShowMoreLabels = {
  more: (count) => `+${String(count)}`,
  less: 'Voir moins',
  moreHint: 'voir tout',
};

type DemoProps = { readonly items: readonly string[]; readonly limit: number };

/** A list of tags under the rule of long lists, as on a work page. */
function TagsDemo({ items, limit }: DemoProps) {
  const list = useShowMore(items, limit);
  return (
    <div className="flex flex-col gap-2">
      <ul id={list.listId} className="flex flex-wrap gap-2">
        {list.visible.map((tag) => (
          <li key={tag}>
            <Badge variant="secondary">{tag}</Badge>
          </li>
        ))}
      </ul>
      {list.collapsible ? (
        <ShowMoreButton
          expanded={list.expanded}
          hiddenCount={list.hiddenCount}
          controls={list.listId}
          onToggle={list.toggle}
          labels={labels}
        />
      ) : null}
    </div>
  );
}

/** Names on one line followed by « +N », as the studios and producers of a work page. */
function NamesDemo({ items, limit }: DemoProps) {
  const list = useShowMore(items, limit);
  return (
    <p className="text-small text-text">
      <span id={list.listId}>{list.visible.join(', ')}</span>{' '}
      {list.collapsible ? (
        <ShowMoreButton
          variant="inline"
          expanded={list.expanded}
          hiddenCount={list.hiddenCount}
          controls={list.listId}
          onToggle={list.toggle}
          labels={inlineLabels}
        />
      ) : null}
    </p>
  );
}

const meta = {
  title: 'Works/ShowMore',
  component: TagsDemo,
  args: { items: tags, limit: 12 },
} satisfies Meta<typeof TagsDemo>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Collapsed: the first 12 tags and « Voir plus (4) ». */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Desktop: Story = { globals: { viewport: { value: '100pct-100pct' } } };

/** Only one item over the limit: the list is shown whole, without a button. */
export const OneHidden: Story = { args: { items: tags.slice(0, 13) } };

/** Under the limit: no button. */
export const Short: Story = { args: { items: tags.slice(0, 4) } };

export const Expanded: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Voir plus (4)' }));
  },
};

export const Inline: Story = {
  render: () => (
    <NamesDemo
      items={['Aniplex', 'Dentsu', 'Shogakukan', 'TOHO', 'Nippon Television', 'Sony Music']}
      limit={3}
    />
  ),
};

export const InlineLight: Story = { ...Inline, globals: { theme: 'light' } };

export const ExpandsAndCollapses: Story = {
  name: '[UI-12] show more expands and collapses',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole('listitem')).toHaveLength(12);
    const button = canvas.getByRole('button', { name: 'Voir plus (4)' });
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(document.getElementById(button.getAttribute('aria-controls') ?? '')).toBe(
      canvas.getByRole('list'),
    );
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(canvas.getAllByRole('listitem')).toHaveLength(16);
    const less = canvas.getByRole('button', { name: 'Voir moins' });
    await expect(less).toHaveAttribute('aria-expanded', 'true');
    await expect(less).toHaveFocus();
    await userEvent.click(less);
    await expect(canvas.getAllByRole('listitem')).toHaveLength(12);
  },
};
