import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import { ThemeToggle } from './ThemeToggle.js';
import type { Theme } from './ThemeToggle.js';

const labels = { toLight: 'Passer au thème clair', toDark: 'Passer au thème sombre' };

const meta = {
  title: 'Preferences/ThemeToggle',
  component: ThemeToggle,
  args: { theme: 'dark', labels, onThemeChange: fn() },
} satisfies Meta<typeof ThemeToggle>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Dark theme, the default: offers the light theme. */
export const Default: Story = {};

/** Light theme: offers the dark theme. */
export const Light: Story = { args: { theme: 'light' }, globals: { theme: 'light' } };

/** Keyboard focus shows the focus ring. */
export const Focused: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(within(canvasElement).getByRole('button')).toHaveFocus();
  },
};

/** Stateful, as in the app: each press switches to the other theme and back. */
export const SwitchesThemes: Story = {
  name: '[PREF-04] theme toggle switches themes',
  render: function Render(args) {
    const [theme, setTheme] = useState<Theme>(args.theme);
    return (
      <ThemeToggle
        {...args}
        theme={theme}
        onThemeChange={(next) => {
          args.onThemeChange(next);
          setTheme(next);
        }}
      />
    );
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: labels.toLight }));
    await expect(args.onThemeChange).toHaveBeenLastCalledWith('light');

    await userEvent.keyboard('{Enter}');
    await expect(args.onThemeChange).toHaveBeenLastCalledWith('dark');
    await expect(canvas.getByRole('button', { name: labels.toLight })).toBeInTheDocument();

    await userEvent.click(canvas.getByRole('button'));
    await expect(args.onThemeChange).toHaveBeenLastCalledWith('light');
    await expect(canvas.getByRole('button', { name: labels.toDark })).toHaveFocus();
  },
};
