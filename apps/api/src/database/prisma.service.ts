import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import type { Env } from '../config/env.js';
import { batchOnlyWithinTransactions } from './request-batching.js';
import { createTenantPool } from './tenant-pool.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly role: string;

  constructor(config: ConfigService<Env, true>) {
    const role = config.get('DATABASE_APP_ROLE', { infer: true });
    super({
      adapter: new PrismaPg(
        createTenantPool(config.get('DATABASE_URL', { infer: true }), role),
      ),
    });
    this.role = role;
    batchOnlyWithinTransactions(this);
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    // Fail at start, not on the first request, if the login may not switch to the app role.
    const [row] = await this.$queryRaw<
      { role: string }[]
    >`SELECT current_user AS role`;
    if (this.role && row?.role !== this.role)
      throw new Error(
        `Database queries must run as "${this.role}" but run as "${row?.role}"`,
      );
    if (!this.role)
      new Logger(PrismaService.name).warn(
        'DATABASE_APP_ROLE is empty: row-level security does not apply to this login',
      );
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
