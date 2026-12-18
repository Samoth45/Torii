import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

import { brokenCover, fakeCover } from '../works.fixtures.js';
import { CoverImage } from './CoverImage.js';
import { PLACEHOLDER_COVER_URLS } from './cover-image.js';

const meta = {
  title: 'Works/CoverImage',
  component: CoverImage,
  args: { src: fakeCover('S', 15) },
  decorators: [
    (Story) => (
      <div className="w-40">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CoverImage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** No image: neutral fallback. */
export const Missing: Story = { args: { src: null } };

/** Default picture of the dataset: same fallback. */
export const Placeholder: Story = { args: { src: PLACEHOLDER_COVER_URLS[0] } };

/** The image fails to load: same fallback, never a broken image. */
export const Broken: Story = { args: { src: brokenCover } };

/** 32 px thumbnail of compact rows. */
export const Thumbnail: Story = { args: { size: 'thumbnail' } };

export const ThumbnailMissing: Story = { args: { size: 'thumbnail', src: null } };

export const FallbackLight: Story = { args: { src: null }, globals: { theme: 'light' } };

export const NeutralFallback: Story = {
  name: '[CAT-03] missing or failing cover shows the neutral fallback',
  render: () => (
    <div className="flex gap-2">
      <CoverImage data-testid="missing" src={null} />
      <CoverImage data-testid="placeholder" src={PLACEHOLDER_COVER_URLS[3]} />
      <CoverImage data-testid="broken" src={brokenCover} />
      <CoverImage data-testid="loaded" src={fakeCover('K', 200)} />
    </div>
  ),
  play: async ({ canvas }) => {
    for (const id of ['missing', 'placeholder', 'broken']) {
      const cover = canvas.getByTestId(id);
      await waitFor(() => expect(cover).toHaveAttribute('data-fallback'));
      await expect(cover.querySelector('img')).toBeNull();
      await expect(cover.querySelector('svg')).not.toBeNull();
    }
    const loaded = canvas.getByTestId('loaded');
    await expect(loaded).not.toHaveAttribute('data-fallback');
    await expect(loaded.querySelector('img')).toHaveAttribute('referrerpolicy', 'no-referrer');
  },
};

/** Above the fold (WorkHeader): loaded at once, high priority (NFR-PERF-02). */
export const Priority: Story = { args: { priority: true } };
