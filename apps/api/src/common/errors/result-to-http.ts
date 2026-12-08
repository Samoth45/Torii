// Controllers convert the Result of a use case with resultToHttp (ADR-027 §4, specs 6.3): the value
// of a success, or an ApiError with the status of specs 4.2, rendered by the global filter.
// A per-operation or redirect code never becomes a response status: ApiError throws a plain Error.
import type { Result } from '@torii/shared';

import { ApiError } from './api-error.js';

export const resultToHttp = <T>(result: Result<T>): T => {
  if ('value' in result) return result.value;
  throw new ApiError(result.error, result.details);
};
