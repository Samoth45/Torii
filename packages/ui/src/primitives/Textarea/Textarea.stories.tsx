import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { Textarea } from './Textarea.js';

const meta = {
  title: 'Primitives/Textarea',
  component: Textarea,
  args: { 'aria-label': 'Commentaire', placeholder: 'Un mot sur cette œuvre…' },
} satisfies Meta<typeof Textarea>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Filled: Story = {
  args: { defaultValue: 'Revu en entier avant la saison 2.\nToujours aussi beau.' },
};

export const Invalid: Story = { args: { 'aria-invalid': true, defaultValue: 'Trop long' } };

export const Disabled: Story = { args: { disabled: true, defaultValue: 'Lecture seule' } };

export const Light: Story = { globals: { theme: 'light' } };

/** Keyboard: Tab focuses the field, Enter adds a line. */
export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const textarea = within(canvasElement).getByRole('textbox', { name: 'Commentaire' });
    await userEvent.tab();
    await expect(textarea).toHaveFocus();
    await userEvent.keyboard('Un{Enter}Deux');
    await expect(textarea).toHaveValue('Un\nDeux');
  },
};
