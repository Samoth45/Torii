import type { Meta, StoryObj } from '@storybook/react-vite';

import tokens from '../../tokens/tokens.json' with { type: 'json' };

import { TYPE_STYLE_CLASSES, TokenPalette } from './TokenPalette.js';
import type { TypeStyleName } from './TokenPalette.js';

const meta = {
  title: 'Design system/Tokens',
  component: TokenPalette,
  args: {
    colors: tokens.color.tokens.map(({ name }) => name),
    typeStyles: Object.keys(TYPE_STYLE_CLASSES) as TypeStyleName[],
    labels: { colors: 'Colors', typography: 'Typography', sample: 'Pour toi cette saison' },
  },
} satisfies Meta<typeof TokenPalette>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Dark theme, the default. */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Empty: Story = { args: { colors: [], typeStyles: [] } };
