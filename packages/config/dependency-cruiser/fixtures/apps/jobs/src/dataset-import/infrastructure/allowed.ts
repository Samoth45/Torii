import { db } from '@torii/db';

import type { DatasetPort } from '../application/ports.js';

export const port = db as unknown as DatasetPort;
