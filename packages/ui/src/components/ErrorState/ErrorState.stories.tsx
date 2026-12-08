import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { Button } from '../../primitives/Button/Button.js';
import { frStates } from '../states.fixtures.js';
import { ErrorState } from './ErrorState.js';

const onRetry = fn();

const meta = {
  title: 'States/ErrorState',
  component: ErrorState,
  args: {
    title: frStates.error.title,
    description: frStates.error.description,
    action: <Button onClick={onRetry}>{frStates.error.action}</Button>,
  },
} satisfies Meta<typeof ErrorState>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Découvrir, Stats: the source failed, retry. */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Desktop: Story = { globals: { viewport: { value: '100pct-100pct' } } };

/** Ma liste: local database error, retry or export (data are never lost). */
export const ListError: Story = {
  args: {
    title: 'Impossible de lire la liste',
    description: 'Les données locales sont illisibles. Exporter la liste avant de réessayer.',
    action: (
      <>
        <Button onClick={onRetry}>Réessayer</Button>
        <Button variant="secondary">Exporter</Button>
      </>
    ),
  },
};

/** In a section of a screen. */
export const Inline: Story = { args: { size: 'inline', headingLevel: 3 } };

export const TitleAndAction: Story = {
  name: '[UI-11] state components render title and action',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Announced at once, with the title and the text.
    const alert = canvas.getByRole('alert');
    await expect(alert).toHaveAccessibleName(frStates.error.title);
    await expect(within(alert).getByRole('heading', { level: 2 })).toHaveTextContent(
      frStates.error.title,
    );
    await expect(alert).toHaveTextContent(frStates.error.description);
    await userEvent.click(within(alert).getByRole('button', { name: frStates.error.action }));
    await expect(onRetry).toHaveBeenCalledOnce();
  },
};
