import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { Button } from '../../primitives/Button/Button.js';
import { frStates } from '../states.fixtures.js';
import { OfflineState } from './OfflineState.js';

const onRetry = fn();

const meta = {
  title: 'States/OfflineState',
  component: OfflineState,
  args: {
    title: frStates.offline.title,
    description: frStates.offline.description,
    action: (
      <Button variant="secondary" onClick={onRetry}>
        {frStates.offline.action}
      </Button>
    ),
  },
} satisfies Meta<typeof OfflineState>;

export default meta;

type Story = StoryObj<typeof meta>;

/** A public page not available locally (UI-11 CA2). */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Desktop: Story = { globals: { viewport: { value: '100pct-100pct' } } };

/** Home: the public sections, while the personal ones come from the local data. */
export const Inline: Story = { args: { size: 'inline', headingLevel: 3 } };

export const TitleAndAction: Story = {
  name: '[UI-11] state components render title and action',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // An explicit offline message, not a blank page nor a technical error (CA2).
    const status = canvas.getByRole('status');
    await expect(status).toHaveAccessibleName(frStates.offline.title);
    await expect(within(status).getByRole('heading', { level: 2 })).toHaveTextContent(
      frStates.offline.title,
    );
    await expect(status).toHaveTextContent(frStates.offline.description);
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(within(status).getByRole('button', { name: frStates.offline.action }));
    await expect(onRetry).toHaveBeenCalledOnce();
  },
};
