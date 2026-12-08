import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { Input } from './Input.js';

const meta = {
  title: 'Primitives/Input',
  component: Input,
  args: { 'aria-label': 'Rechercher', placeholder: 'Titre, studio, auteur…' },
} satisfies Meta<typeof Input>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Filled: Story = { args: { defaultValue: 'Frieren' } };

/** Labelled by a <label>, as in forms. */
export const WithLabel: Story = {
  args: { id: 'episodes', type: 'number', defaultValue: 12, 'aria-label': undefined },
  render: (args) => (
    <div className="flex flex-col gap-2">
      <label htmlFor="episodes" className="text-small text-text-muted">
        Épisodes vus
      </label>
      <Input {...args} />
    </div>
  ),
};

/** Invalid: `danger` border, the message is linked by `aria-describedby`. */
export const Invalid: Story = {
  args: { 'aria-invalid': true, 'aria-describedby': 'score-error', defaultValue: '12' },
  render: (args) => (
    <div className="flex flex-col gap-2">
      <Input {...args} />
      <p id="score-error" className="text-small text-danger">
        La note va de 0 à 10.
      </p>
    </div>
  ),
};

export const Disabled: Story = { args: { disabled: true, defaultValue: 'Frieren' } };

export const Light: Story = { globals: { theme: 'light' } };

/** Keyboard: Tab focuses the field, typing fills it. */
export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole('textbox', { name: 'Rechercher' });
    await userEvent.tab();
    await expect(input).toHaveFocus();
    await userEvent.keyboard('Mushishi');
    await expect(input).toHaveValue('Mushishi');
  },
};
