import type { Meta, StoryObj } from '@storybook/react-vite';

// Sonde : contraste insuffisant volontaire. Chargée seulement si A11Y_PROBE=1, pour prouver
// que l'addon a11y fait bien échouer les tests de stories (parameters.a11y.test = 'error').
function LowContrast() {
  return <p style={{ color: '#cccccc', background: '#ffffff' }}>Texte peu lisible</p>;
}

const meta = { title: 'Probe/LowContrast', component: LowContrast } satisfies Meta<typeof LowContrast>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
