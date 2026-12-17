import { PlatformAdmins } from '../../common/guards/platform-admin.guard.js';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Duration } from '@nestjs/authentication';
import type { Env } from '../../config/env.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';
import { PrismaRefreshTokenStore } from './prisma-refresh-token.store.js';
import './authentication.types.js';

@Module({
  imports: [
    // Global guard: every route needs a signed-in user unless marked @Public().
    AuthenticationModule.forRootAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        accessToken: {
          key: config.get('JWT_SECRET', { infer: true }),
          issuer: config.get('JWT_ISSUER', { infer: true }),
          audience: 'libms-web',
          ttl: config.get('ACCESS_TOKEN_TTL', { infer: true }) as Duration,
        },
        refreshToken: {
          ttl: config.get('REFRESH_TOKEN_TTL', { infer: true }) as Duration,
          absoluteTtl: config.get('REFRESH_TOKEN_ABSOLUTE_TTL', {
            infer: true,
          }) as Duration,
        },
      }),
    }),
    // Login, signup and refresh: at most AUTH_RATE_LIMIT calls per minute per IP.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => [
        { ttl: 60_000, limit: config.get('AUTH_RATE_LIMIT', { infer: true }) },
      ],
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthProvider, PrismaRefreshTokenStore, PlatformAdmins],
  exports: [AuthService],
})
export class AuthModule {}
