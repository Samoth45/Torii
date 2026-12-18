import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

import { Badge } from '../../primitives/Badge/Badge.js';
import { Button } from '../../primitives/Button/Button.js';
import { brokenCover, fakeBanner, fakeCover, frieren } from '../works.fixtures.js';
import { WorkHeader } from './WorkHeader.js';

const meta = {
  title: 'Works/WorkHeader',
  component: WorkHeader,
  args: {
    titles: frieren,
    locale: 'fr',
    coverUrl: fakeCover('F', 160),
    bannerUrl: fakeBanner(200),
    meta: <p className="text-small text-text-muted">Série TV · Automne 2023 · 28 épisodes</p>,
    actions: <Button>Ajouter à ma liste</Button>,
  },
} satisfies Meta<typeof WorkHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

/** TMDB banner behind the veil. */
export const Default: Story = {};

export const Light: Story = { globals: { theme: 'light' } };

export const Desktop: Story = { globals: { viewport: { value: '100pct-100pct' } } };

/** No banner: the cover, blurred. */
export const BlurredCover: Story = { args: { bannerUrl: null } };

/** Neither banner nor cover: plain strip and neutral cover. */
export const NoImage: Story = { args: { bannerUrl: null, coverUrl: null } };

/** Only the default title is known: a single title. */
export const DefaultTitleOnly: Story = {
  args: { titles: { defaultTitle: 'Berserk' }, meta: undefined, actions: undefined },
};

/** A work removed from the dataset keeps its page, with a notice (SRC-01 CA1). */
export const Retired: Story = {
  args: { notice: <Badge variant="outline">Retirée du catalogue</Badge> },
};

export const BackgroundChoice: Story = {
  name: '[UI-09] blurred cover background without banner',
  render: () => (
    <div className="flex flex-col gap-8">
      <WorkHeader
        data-testid="banner"
        titles={frieren}
        locale="fr"
        coverUrl={fakeCover('F', 160)}
        bannerUrl={fakeBanner(200)}
      />
      <WorkHeader
        data-testid="cover"
        titles={frieren}
        locale="fr"
        coverUrl={fakeCover('F', 160)}
        bannerUrl={null}
      />
      <WorkHeader
        data-testid="broken-banner"
        titles={frieren}
        locale="fr"
        coverUrl={fakeCover('F', 160)}
        bannerUrl={brokenCover}
      />
      <WorkHeader data-testid="none" titles={frieren} locale="fr" coverUrl={null} />
    </div>
  ),
  play: async ({ canvas }) => {
    const backdrop = (id: string) => {
      const element = canvas.getByTestId(id).querySelector('[data-slot="work-header-backdrop"]');
      if (!(element instanceof HTMLElement)) throw new Error(`no backdrop in ${id}`);
      return element;
    };
    // The banner is shown as is: no filter on the TMDB file.
    const banner = backdrop('banner');
    await expect(banner).toHaveAttribute('data-background', 'banner');
    const bannerImage = banner.querySelector('img');
    await expect(bannerImage).toHaveAttribute('src', fakeBanner(200));
    await expect(bannerImage?.className).not.toMatch(/blur/);
    // Without a banner, or when it fails: the cover, blurred.
    const cover = backdrop('cover');
    await expect(cover).toHaveAttribute('data-background', 'cover');
    await expect(cover.querySelector('img')?.className).toMatch(/blur/);
    await waitFor(() =>
      expect(backdrop('broken-banner')).toHaveAttribute('data-background', 'cover'),
    );
    await expect(backdrop('none')).toHaveAttribute('data-background', 'none');
    // The main title is the heading of the page.
    await expect(canvas.getAllByRole('heading', { level: 1 })[0]).toHaveTextContent('Frieren');
  },
};

/** Facts taller than the cover (long lists unfolded, UI-12): the cover keeps its 2:3 ratio. */
export const LongMeta: Story = {
  name: '[UI-09] cover keeps its ratio beside facts taller than it',
  args: {
    meta: (
      <ul className="flex flex-col gap-2 text-small text-text-muted">
        {Array.from({ length: 16 }, (_, index) => (
          <li key={index}>Producteur {index + 1}</li>
        ))}
      </ul>
    ),
  },
  play: async ({ canvasElement }) => {
    const cover = canvasElement.querySelector(
      '[data-slot="work-header"] .aspect-\\(--cover-ratio\\)',
    );
    if (!(cover instanceof HTMLElement)) throw new Error('no cover');
    const { width, height } = cover.getBoundingClientRect();
    await expect(Math.abs(height / width - 3 / 2)).toBeLessThan(0.02);
  },
};
