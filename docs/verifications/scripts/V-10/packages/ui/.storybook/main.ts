import type { StorybookConfig } from '@storybook/react-vite';

// DOCGEN=react-docgen-typescript pour tester le docgen qui s'appuie sur l'API TypeScript ;
// par défaut, Storybook utilise react-docgen (Babel), indépendant de TypeScript.
const docgen = (process.env.DOCGEN ?? 'react-docgen') as 'react-docgen' | 'react-docgen-typescript';

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.tsx', ...(process.env.A11Y_PROBE === '1' ? ['../probe/*.stories.tsx'] : [])],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y', '@storybook/addon-vitest'],
  framework: { name: '@storybook/react-vite', options: {} },
  typescript: { reactDocgen: docgen },
  core: { disableTelemetry: true },
};

export default config;
