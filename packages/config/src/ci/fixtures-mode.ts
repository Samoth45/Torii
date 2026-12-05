// CI guard (NFR-MAINT-02, specs 9.2): CI never calls the real sources. Every workflow that runs the
// tests sets `SOURCES_MODE=fixtures`; the first step of the checks fails when it is not set.
// The value is never printed: only the variable name.

export type FixturesModeCheck =
  { readonly ok: true } | { readonly ok: false; readonly message: string };

export const checkFixturesMode = (
  env: Readonly<Record<string, string | undefined>>,
): FixturesModeCheck =>
  env['SOURCES_MODE'] === 'fixtures'
    ? { ok: true }
    : {
        ok: false,
        message:
          'SOURCES_MODE must be "fixtures" in CI: real sources are never called (NFR-MAINT-02)',
      };
