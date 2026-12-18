import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { CharacterList } from './CharacterList.js';
import type { PersonGroup } from './CharacterList.js';

const characters: PersonGroup = {
  key: 'characters',
  title: 'Personnages',
  people: [
    { key: 'frieren', name: 'Frieren', detail: 'Principal' },
    { key: 'fern', name: 'Fern', detail: 'Principal' },
    { key: 'stark', name: 'Stark', detail: 'Principal' },
    { key: 'himmel', name: 'Himmel', detail: 'Secondaire' },
  ],
};

const staff: PersonGroup = {
  key: 'staff',
  title: 'Staff',
  people: [
    { key: 'saitou', name: 'Saitou, Keiichirou', detail: 'Director, Storyboard' },
    { key: 'suzuki', name: 'Suzuki, Tomohiro', detail: 'Series Composition' },
  ],
};

const meta = {
  title: 'Works/CharacterList',
  component: CharacterList,
  args: { title: 'Personnages et staff', groups: [characters, staff] },
} satisfies Meta<typeof CharacterList>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Desktop: Story = { globals: { viewport: { value: '100pct-100pct' } } };

const manyStaff: PersonGroup = {
  ...staff,
  people: Array.from({ length: 10 }, (_, index) => ({
    key: `staff-${String(index)}`,
    name: `Staff member ${String(index + 1)}`,
    detail: 'Key Animation',
  })),
};

/** Over the limit (UI-12): each group shows its first people and its own « Voir plus ». */
export const Many: Story = {
  args: {
    groups: [characters, manyStaff],
    limit: 3,
    showMoreLabels: { more: (count) => `Voir plus (${String(count)})`, less: 'Voir moins' },
  },
};

/** The staff call failed: characters alone. */
export const CharactersOnly: Story = { args: { groups: [characters, { ...staff, people: [] }] } };

/** Source disabled or down: nothing is rendered. */
export const Empty: Story = { args: { groups: [] } };

export const SectionAbsent: Story = {
  name: '[CAT-07] people section is absent without characters or staff',
  args: { groups: [{ ...characters, people: [] }] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-slot="character-list"]')).toBeNull();
  },
};
