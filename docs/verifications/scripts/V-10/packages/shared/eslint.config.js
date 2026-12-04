import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// Lint typé (type-aware) : projectService s'appuie sur l'API du compilateur TypeScript.
export default tseslint.config(
  { ignores: ['dist/**', 'eslint.config.js', 'vitest.config.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // Règles qui n'existent qu'avec les informations de type : prouvent que le lint typé tourne.
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
    },
  },
);
