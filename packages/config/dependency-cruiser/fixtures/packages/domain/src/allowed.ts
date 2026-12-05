import type { Result } from '@torii/shared';

import { merge } from './merge.js';

export type Merged = Result<typeof merge>;
