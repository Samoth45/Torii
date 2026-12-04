import type { Preview } from '@storybook/react-vite';

const preview: Preview = {
  parameters: {
    // Une violation axe fait échouer le test de la story (NFR-A11Y-04, NFR-MAINT-06).
    a11y: { test: 'error' },
  },
};

export default preview;
