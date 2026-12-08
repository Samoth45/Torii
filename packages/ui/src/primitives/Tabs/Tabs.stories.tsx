import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { Tabs, TabsContent, TabsList, TabsTrigger } from './Tabs.js';

const meta: Meta<typeof Tabs> = {
  title: 'Primitives/Tabs',
  component: Tabs,
  args: { defaultValue: 'anime' },
  render: (args) => (
    <Tabs {...args}>
      <TabsList aria-label="Type d’œuvre">
        <TabsTrigger value="anime">Anime</TabsTrigger>
        <TabsTrigger value="manga">Manga</TabsTrigger>
        <TabsTrigger value="novel" disabled>
          Romans
        </TabsTrigger>
      </TabsList>
      <TabsContent value="anime" className="text-body">
        12 anime en cours
      </TabsContent>
      <TabsContent value="manga" className="text-body">
        3 manga en cours
      </TabsContent>
    </Tabs>
  ),
};

export default meta;

type Story = StoryObj<typeof Tabs>;

export const Default: Story = {};

export const SecondSelected: Story = { args: { defaultValue: 'manga' } };

export const Light: Story = { globals: { theme: 'light' } };

/** Keyboard: Tab enters the active tab, arrows move and select, disabled tabs are skipped. */
export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.tab();
    await expect(canvas.getByRole('tab', { name: 'Anime' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    const manga = canvas.getByRole('tab', { name: 'Manga' });
    await expect(manga).toHaveFocus();
    await expect(manga).toHaveAttribute('aria-selected', 'true');
    await expect(canvas.getByRole('tabpanel', { name: 'Manga' })).toHaveTextContent('3 manga');
    await userEvent.keyboard('{ArrowRight}');
    await expect(canvas.getByRole('tab', { name: 'Anime' })).toHaveFocus();
  },
};
