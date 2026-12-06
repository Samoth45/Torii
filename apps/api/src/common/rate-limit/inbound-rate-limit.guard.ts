// Inbound rate limit (NFR-SEC-03, specs 4.4), put on a route by `@RateLimit(policy)`. The quota
// key is the signed-in user, or the visitor IP hashed with RATE_LIMIT_SALT: two guests behind
// different IPs never share a quota. The IP is trusted only when the proxy secret is valid
// (ProxySecretGuard, D-26); without it, the route is not limited by IP and the event is logged.
// Refusal: `429 RATE_LIMITED` with `Retry-After`.
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/env.js';
import { ApiError } from '../errors/api-error.js';
import { clientIpOf } from '../security/client-ip.js';
import { currentUserIdOf } from '../security/current-user.js';
import { hashIp } from './hashed-ip.js';
import { INBOUND_LIMITER } from './inbound-limiter.js';
import type { InboundLimiter } from './inbound-limiter.js';
import { INBOUND_POLICIES } from './inbound-policies.js';
import type { InboundPolicies, InboundPolicyName } from './inbound-policies.js';

export const RATE_LIMIT_POLICY = Symbol('RATE_LIMIT_POLICY');

interface LimitedResponse {
  setHeader(name: string, value: string): void;
}

@Injectable()
export class InboundRateLimitGuard implements CanActivate {
  private readonly logger = new Logger('InboundRateLimitGuard');
  private readonly salt: string;

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(APP_CONFIG) config: AppConfig,
    @Inject(INBOUND_POLICIES) private readonly policies: InboundPolicies,
    @Inject(INBOUND_LIMITER) private readonly limiter: InboundLimiter,
  ) {
    this.salt = config.RATE_LIMIT_SALT;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const name = this.reflector.get<InboundPolicyName | undefined>(
      RATE_LIMIT_POLICY,
      context.getHandler(),
    );
    if (name === undefined) return true;
    const http = context.switchToHttp();
    const request = http.getRequest<object>();
    const identifier = this.identifierOf(name, request);
    if (identifier === undefined) {
      this.logger.warn(`No user and no trusted visitor IP: ${name} not limited`);
      return true;
    }
    const decision = await this.limiter.check(name, identifier);
    if (!('retryAfterSeconds' in decision)) return true;
    http
      .getResponse<LimitedResponse>()
      .setHeader('Retry-After', String(decision.retryAfterSeconds));
    throw new ApiError('RATE_LIMITED');
  }

  private identifierOf(name: InboundPolicyName, request: object): string | undefined {
    const { key } = this.policies[name];
    const userId = key === 'ip' ? undefined : currentUserIdOf(request);
    if (userId !== undefined) return `user:${userId}`;
    if (key === 'user') return undefined;
    const ip = clientIpOf(request);
    return ip === undefined ? undefined : `ip:${hashIp(ip, this.salt)}`;
  }
}
