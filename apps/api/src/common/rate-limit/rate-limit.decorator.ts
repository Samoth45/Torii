// `@RateLimit('syncPush')` limits a route with a policy of specs 4.4. The guard needs the user,
// so it must run after SessionGuard: put SessionGuard on the controller, or write `@RateLimit`
// above `@UseGuards(SessionGuard)` (method guards run in the order they are declared).
import { SetMetadata, UseGuards, applyDecorators } from '@nestjs/common';

import { InboundRateLimitGuard, RATE_LIMIT_POLICY } from './inbound-rate-limit.guard.js';
import type { InboundPolicyName } from './inbound-policies.js';

export const RateLimit = (policy: InboundPolicyName): MethodDecorator =>
  applyDecorators(SetMetadata(RATE_LIMIT_POLICY, policy), UseGuards(InboundRateLimitGuard));
