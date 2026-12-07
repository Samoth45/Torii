// Every story: design system styles, dark theme by default with a light toggle (`data-theme` on
// <html>, specs 7.4), 360 px mobile viewport, and an axe violation fails its test (NFR-A11Y-04).
import { withThemeByDataAttribute } from '@storybook/addon-themes';
import type { Preview } from '@storybook/react-vite';

import '../src/styles/globals.css';

const preview: Preview = {
  decorators: [
    withThemeByDataAttribute({
      themes: { dark: 'dark', light: 'light' },
      defaultTheme: 'dark',
      attributeName: 'data-theme',
    }),
  ],
  parameters: {
    a11y: { test: 'error' },
    viewport: {
      options: {
        mobile360: { name: 'Mobile 360 px', styles: { width: '360px', height: '780px' } },
      },
    },
  },
  initialGlobals: {
    viewport: { value: 'mobile360', isRotated: false },
  },
};

export default preview;
