import { eq } from 'drizzle-orm';

import type { ListEntryRepository } from '../application/ports/repository.js';
import { push } from '../application/commands/push.js';

export const adapter = { eq, push } as unknown as ListEntryRepository;
