import { Injectable } from '@nestjs/common';
import type { ActivityPage, AuthUser } from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

type Tx = Prisma.TransactionClient;

export interface ActivityInput {
  branchId: string | null;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  data?: Prisma.InputJsonValue;
}

/** The audit trail: who did which money action, when. Written in the same transaction as the action. */
@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  record(tx: Tx, actor: AuthUser, entry: ActivityInput) {
    return tx.activityLog.create({
      data: {
        libraryId: actor.libraryId,
        actorId: actor.id,
        branchId: entry.branchId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        summary: entry.summary,
        data: entry.data,
      },
    });
  }

  /** Owners see everything; managers only their branches' entries (not library-wide ones). */
  async list(
    actor: AuthUser,
    query: { branchId?: string; page: number; pageSize: number },
  ): Promise<ActivityPage> {
    const where: Prisma.ActivityLogWhereInput = { libraryId: actor.libraryId };
    if (actor.role !== 'OWNER') {
      const assigned = await this.prisma.userBranch.findMany({
        where: { userId: actor.id },
        select: { branchId: true },
      });
      const ids = assigned.map((a) => a.branchId);
      where.branchId = {
        in: query.branchId ? ids.filter((id) => id === query.branchId) : ids,
      };
    } else if (query.branchId) {
      where.branchId = query.branchId;
    }
    const [total, rows] = await Promise.all([
      this.prisma.activityLog.count({ where }),
      this.prisma.activityLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { actor: { select: { name: true } } },
      }),
    ]);
    const branchIds = [
      ...new Set(
        rows.map((r) => r.branchId).filter((id): id is string => Boolean(id)),
      ),
    ];
    const branches = await this.prisma.branch.findMany({
      where: { id: { in: branchIds } },
      select: { id: true, name: true },
    });
    const branchName = new Map(branches.map((b) => [b.id, b.name]));
    return {
      items: rows.map((r) => ({
        id: r.id,
        branchId: r.branchId,
        branchName: r.branchId ? (branchName.get(r.branchId) ?? null) : null,
        actorName: r.actor?.name ?? null,
        action: r.action,
        summary: r.summary,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}
