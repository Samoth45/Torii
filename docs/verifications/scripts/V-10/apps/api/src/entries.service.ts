import { Injectable } from '@nestjs/common';
import { formatProgress, parseListEntry, type Result } from '@v10/shared';

@Injectable()
export class EntriesService {
  describe(input: unknown): Result<string> {
    const parsed = parseListEntry(input);
    return parsed.ok ? { ok: true, value: formatProgress(parsed.value, 12) } : parsed;
  }
}
