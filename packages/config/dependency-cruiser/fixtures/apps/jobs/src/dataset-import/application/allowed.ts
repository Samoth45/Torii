import { merge } from '@torii/domain';

import type { DatasetPort } from './ports.js';

export const run = (port: DatasetPort) => [merge, port];
