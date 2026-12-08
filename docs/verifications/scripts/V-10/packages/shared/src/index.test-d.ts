import { expectTypeOf, test } from 'vitest';
import { parseListEntry, type ListStatus } from './index.js';

test('types of the shared API', () => {
  expectTypeOf(parseListEntry).returns.toHaveProperty('ok');
  expectTypeOf<ListStatus>().toEqualTypeOf<'planned' | 'current' | 'completed' | 'paused' | 'dropped'>();
});
