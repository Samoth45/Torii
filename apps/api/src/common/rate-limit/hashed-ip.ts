// Visitor IP in rate-limit keys (specs 4.4, ADR-009): HMAC-SHA256 with RATE_LIMIT_SALT, truncated
// to 16 bytes. Redis never holds the IP itself.
import { createHmac } from 'node:crypto';

export const hashIp = (ip: string, salt: string): string =>
  createHmac('sha256', salt).update(ip).digest().subarray(0, 16).toString('base64url');
