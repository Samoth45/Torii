// What the Content-Security-Policy of the app must allow for the primitives (D-49), exported on its
// own (`@torii/ui/csp`) so that proxy.ts does not load the components.

/**
 * Sonner (Toast) inserts its stylesheet in a <style> element when it loads, without a nonce and
 * with no way to turn it off. It appends the element empty, then writes the CSS: the browser checks
 * both contents. Both are fixed for a given version, so style-src allows these exact contents by
 * their hashes: the empty stylesheet, then Sonner's. `csp.test.ts` recomputes them from the
 * installed Sonner and fails on an upgrade that changes the CSS: copy the new value here.
 */
export const TOASTER_STYLE_HASHES = [
  "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='",
  "'sha256-StEaX+se6YS7pqjzrzMIA0KaX9zF/8zAhvQXZAe5epY='",
] as const;
