import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { berserk, deathNote, kaguya, titans } from '../works.fixtures.js';
import { WorkTitle } from './WorkTitle.js';

const meta = {
  title: 'Works/WorkTitle',
  component: WorkTitle,
  args: { titles: titans, locale: 'fr' },
  decorators: [
    (Story) => (
      <div className="w-40">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkTitle>;

export default meta;

type Story = StoryObj<typeof meta>;

/** French interface: French title, default title under it. */
export const Default: Story = {};

/** English interface: English title. */
export const English: Story = { args: { locale: 'en' } };

/** French interface, no French title: English title (LANG-02 CA1). */
export const NoFrenchTitle: Story = {
  args: { titles: { defaultTitle: titans.defaultTitle, englishTitle: titans.englishTitle } },
};

/** Default title identical to the main title: shown once (LANG-02 CA2). */
export const Identical: Story = {
  name: '[LANG-02] identical default title is shown once',
  args: { titles: deathNote },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText('Death Note')).toHaveLength(1);
  },
};

/** No localized title known (work never opened, source down): default title alone. */
export const DefaultOnly: Story = { args: { titles: berserk } };

/** Long title: two lines, then an ellipsis; the default title on one line. */
export const LongTitle: Story = {
  args: { titles: kaguya, locale: 'en' },
  play: async ({ canvasElement }) => {
    const main = canvasElement.querySelector<HTMLElement>('[data-slot="work-title-main"]');
    if (main === null) throw new Error('main title missing');
    const lineHeight = Number.parseFloat(getComputedStyle(main).lineHeight);
    await expect(main.getBoundingClientRect().height).toBeLessThanOrEqual(lineHeight * 2 + 1);
  },
};

/** Row layout (WorkRow): one line each. */
export const Row: Story = { args: { layout: 'row', titles: kaguya } };

export const Light: Story = { globals: { theme: 'light' } };
