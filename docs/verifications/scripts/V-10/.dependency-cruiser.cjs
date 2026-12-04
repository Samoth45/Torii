/** Règles réduites de la section 6.2, pour vérifier que dependency-cruiser résout les imports TypeScript. */
module.exports = {
  forbidden: [
    {
      name: 'shared-only-zod',
      severity: 'error',
      from: { path: '^packages/shared/src', pathNot: '\.test(-d)?\.ts$' },
      to: { dependencyTypes: ['npm', 'npm-dev', 'local'], pathNot: ['^packages/shared', 'zod'] },
    },
    {
      name: 'ui-no-apps',
      severity: 'error',
      from: { path: '^packages/ui[^/]*/src' },
      to: { path: '^apps/' },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: ['node_modules', '(^|/)dist/'] },
    exclude: { path: '(^|/)(\.next|storybook-static)/' },
    tsConfig: { fileName: 'tsconfig.depcruise.json' },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.d.ts'],
    },
  },
};
