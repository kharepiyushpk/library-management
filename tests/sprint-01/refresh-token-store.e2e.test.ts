import { AuthenticationStorage } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../apps/api/src/database/prisma.service.js';
import { PrismaRefreshTokenStore } from '../../apps/api/src/modules/auth/prisma-refresh-token.store.js';
import { validateEnv } from '../../apps/api/src/config/env.js';

// The official contract suite of @nestjs/authentication, run against our PostgreSQL store,
// including the concurrency cases (two refreshes of one token: exactly one may win).
describe('Sprint 1 · PostgreSQL refresh-token store contract (e2e)', () => {
  const config = new ConfigService(validateEnv(process.env));
  const prisma = new PrismaService(config as never);
  const storage = { registerSource: () => undefined } as unknown as AuthenticationStorage;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const cases = authenticationStoreContract(
    () => ({ refreshTokens: new PrismaRefreshTokenStore(prisma, storage) }),
    { contracts: ['refreshTokens'], concurrent: true },
  );

  for (const testCase of cases) {
    it(testCase.name, () => testCase.run());
  }
});
