import { merge } from '@torii/domain';

import type { ListEntryRepository } from '../ports/repository.js';
import { pull } from '../queries/pull.js';

export const push = (repository: ListEntryRepository) => [merge, pull, repository];
