import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma, type RefreshToken } from '../../generated/prisma/client.js';

/** Refresh tokens in PostgreSQL. Follows the RefreshTokenStore contract of @nestjs/authentication. */
@Injectable()
export class PrismaRefreshTokenStore implements RefreshTokenStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.prisma.refreshToken.findUnique({ where: { id } });
    return row ? toRecord(row) : undefined;
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.prisma.refreshToken.create({
      data: {
        id: record.id,
        familyId: record.familyId,
        userId: record.userId,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        familyExpiresAt: record.familyExpiresAt,
        usedAt: record.usedAt ?? null,
        claims:
          (record.claims as Prisma.InputJsonValue | undefined) ??
          Prisma.JsonNull,
      },
    });
    // Keep the table bounded: families past their absolute expiry can go.
    await this.prisma.refreshToken.deleteMany({
      where: { familyExpiresAt: { lt: record.createdAt } },
    });
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    // One conditional write, so of two concurrent calls exactly one wins.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: at },
    });
    return count === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.prisma.revokedTokenFamily.createMany({
      data: [{ familyId }],
      skipDuplicates: true,
    });
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    return (
      (await this.prisma.revokedTokenFamily.count({ where: { familyId } })) > 0
    );
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    const families = await this.prisma.refreshToken.findMany({
      where: { userId },
      select: { familyId: true },
      distinct: ['familyId'],
    });
    if (families.length === 0) return;
    await this.prisma.revokedTokenFamily.createMany({
      data: families,
      skipDuplicates: true,
    });
  }
}

function toRecord(row: RefreshToken): RefreshTokenRecord {
  const record: RefreshTokenRecord = {
    id: row.id,
    familyId: row.familyId,
    userId: row.userId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    familyExpiresAt: row.familyExpiresAt,
  };
  // Optional fields come back absent, never null (store contract).
  if (row.usedAt) record.usedAt = row.usedAt;
  if (
    row.claims !== null &&
    typeof row.claims === 'object' &&
    !Array.isArray(row.claims)
  ) {
    record.claims = row.claims as Record<string, unknown>;
  }
  return record;
}
