import type { Meta, StoryObj } from '@storybook/react-vite';
import { ListPlus, SearchX } from 'lucide-react';
import { expect, fn, userEvent, within } from 'storybook/test';

import { Button } from '../../primitives/Button/Button.js';
import { frStates } from '../states.fixtures.js';
import { EmptyState } from './EmptyState.js';

const onReset = fn();

const meta = {
  title: 'States/EmptyState',
  component: EmptyState,
  args: {
    icon: SearchX,
    title: frStates.empty.title,
    description: frStates.empty.description,
    action: (
      <Button variant="secondary" onClick={onReset}>
        {frStates.empty.action}
      </Button>
    ),
  },
} satisfies Meta<typeof EmptyState>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Découvrir: no result for the filters. */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Desktop: Story = { globals: { viewport: { value: '100pct-100pct' } } };

/** Ma liste, empty: several actions (design system: never a blank page). */
export const EmptyList: Story = {
  args: {
    icon: ListPlus,
    title: frStates.emptyList.title,
    description: frStates.emptyList.description,
    action: (
      <>
        <Button>Découvrir</Button>
        <Button variant="secondary">Importer</Button>
      </>
    ),
  },
};

/** Default icon, no action (Stats: « pas encore de données »). */
export const NoAction: Story = {
  render: () => <EmptyState title="Pas encore de données" />,
};

/** In a section of a screen. */
export const Inline: Story = { args: { size: 'inline', headingLevel: 3 } };

export const TitleAndAction: Story = {
  name: '[UI-11] state components render title and action',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const region = canvas.getByRole('region', { name: frStates.empty.title });
    await expect(within(region).getByRole('heading', { level: 2 })).toHaveTextContent(
      frStates.empty.title,
    );
    await expect(region).toHaveTextContent(frStates.empty.description);
    await userEvent.click(within(region).getByRole('button', { name: frStates.empty.action }));
    await expect(onReset).toHaveBeenCalledOnce();
  },
};
