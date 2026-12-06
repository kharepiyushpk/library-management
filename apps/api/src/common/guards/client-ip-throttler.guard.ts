import { timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Env } from '../../config/env.js';

export const INTERNAL_KEY_HEADER = 'x-internal-key';
export const CLIENT_IP_HEADER = 'x-client-ip';

interface TrackedRequest {
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
}

/**
 * Rate limits per real user IP. Logins reach the API through the web server, so `req.ip` is the
 * web server's address for everyone. The web server sends the user's IP in `x-client-ip`, and the
 * API believes it only when `x-internal-key` matches INTERNAL_API_KEY; otherwise `req.ip` is used.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  @Inject(ConfigService) private readonly config!: ConfigService<Env, true>;

  protected override getTracker(req: Record<string, any>): Promise<string> {
    return Promise.resolve(
      trackerFor(
        req as TrackedRequest,
        this.config.get('INTERNAL_API_KEY', { infer: true }),
      ),
    );
  }
}

export function trackerFor(
  req: TrackedRequest,
  internalKey: string | undefined,
): string {
  const clientIp = single(req.headers[CLIENT_IP_HEADER]);
  const key = single(req.headers[INTERNAL_KEY_HEADER]);
  if (internalKey && clientIp && key && safeEqual(key, internalKey))
    return clientIp;
  return req.ip ?? 'unknown';
}

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
