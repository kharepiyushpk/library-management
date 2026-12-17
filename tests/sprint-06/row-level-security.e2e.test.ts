import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { vi } from 'vitest';
import type { BranchSummary } from '@libms/shared';
import { runAsLibrary } from '../../apps/api/src/common/tenant/tenant-context.js';
import { PrismaService } from '../../apps/api/src/database/prisma.service.js';
import { BranchAccess } from '../../apps/api/src/modules/branches/branch-access.service.js';
import { createTestApp } from '../helpers/app.js';
import { bearer, createBranch, signupOwner } from '../helpers/fixtures.js';

/**
 * Row-level security is the second guard: even a query that forgets `libraryId` must not see or
 * write another library's rows while a library is set. These tests go around the services on purpose.
 */
describe('Sprint 6 · row-level security (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  type Tenant = { libraryId: string; branchId: string; token: string };
  let a: Tenant;
  let b: Tenant;

  const setup = async (name: string) => {
    const owner = await signupOwner(app, name);
    const branch = await createBranch(app, owner.tokens.accessToken);
    return {
      libraryId: owner.user.libraryId,
      branchId: branch.id,
      token: owner.tokens.accessToken,
    };
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    a = await setup('RLS Library A');
    b = await setup('RLS Library B');
  });

  afterAll(async () => {
    await app.close();
  });

  it('runs queries as the app role, not the table owner', async () => {
    const [row] = await prisma.$queryRaw<{ role: string; bypass: boolean }[]>`
      SELECT current_user AS role, rolbypassrls AS bypass FROM pg_roles WHERE rolname = current_user`;
    expect(row).toEqual({ role: 'libms_app', bypass: false });
  });

  it('hides other libraries even when a query forgets the libraryId filter', async () => {
    const seen = await runAsLibrary(a.libraryId, () =>
      prisma.branch.findMany({ where: { id: { in: [a.branchId, b.branchId] } } }),
    );
    expect(seen.map((x) => x.id)).toEqual([a.branchId]);

    const other = await runAsLibrary(a.libraryId, () =>
      prisma.library.findUnique({ where: { id: b.libraryId } }),
    );
    expect(other).toBeNull();

    // Raw SQL is filtered as well.
    const raw = await runAsLibrary(
      a.libraryId,
      () =>
        prisma.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::int AS n FROM branches WHERE library_id = ${b.libraryId}::uuid`,
    );
    expect(raw[0]!.n).toBe(0);
  });

  it('refuses to write, change or delete rows of another library', async () => {
    await expect(
      runAsLibrary(a.libraryId, () =>
        prisma.branch.create({ data: { libraryId: b.libraryId, name: 'Planted' } }),
      ),
    ).rejects.toThrow(/row-level security/);

    const renamed = await runAsLibrary(a.libraryId, () =>
      prisma.branch.updateMany({ where: { id: b.branchId }, data: { name: 'Hijacked' } }),
    );
    expect(renamed.count).toBe(0);

    const removed = await runAsLibrary(a.libraryId, () =>
      prisma.branch.deleteMany({ where: { id: b.branchId } }),
    );
    expect(removed.count).toBe(0);

    // Moving an own row into another library is refused too.
    await expect(
      runAsLibrary(a.libraryId, () =>
        prisma.branch.update({ where: { id: a.branchId }, data: { libraryId: b.libraryId } }),
      ),
    ).rejects.toThrow(/row-level security/);

    const still = await prisma.branch.findUniqueOrThrow({ where: { id: b.branchId } });
    expect(still.name).not.toBe('Hijacked');
  });

  it('keeps the right library when requests for different libraries share connections', async () => {
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, i) => {
        const mine = i % 2 === 0 ? a : b;
        return runAsLibrary(mine.libraryId, async () => {
          const rows = await prisma.branch.findMany({
            where: { id: { in: [a.branchId, b.branchId] } },
            select: { id: true },
          });
          return rows.length === 1 && rows[0]!.id === mine.branchId;
        });
      }),
    );
    expect(results.every(Boolean)).toBe(true);
  });

  it('findUnique calls of different libraries in the same moment each find their own row', async () => {
    // Prisma would merge these into one query run for the first caller's library.
    const found = await Promise.all(
      Array.from({ length: 20 }, (_, i) => {
        const mine = i % 2 === 0 ? a : b;
        return runAsLibrary(mine.libraryId, async () => {
          const row = await prisma.branch.findUnique({ where: { id: mine.branchId } });
          return row?.id === mine.branchId;
        });
      }),
    );
    expect(found.every(Boolean)).toBe(true);
  });

  it('a failed transaction does not leave the connection stuck or on the wrong library', async () => {
    await expect(
      runAsLibrary(a.libraryId, () =>
        prisma.$transaction(async (tx) => {
          await tx.branch.findMany({ where: { libraryId: a.libraryId } });
          await tx.branch.create({ data: { libraryId: b.libraryId, name: 'Planted again' } });
        }),
      ),
    ).rejects.toThrow();
    const afterwards = await runAsLibrary(b.libraryId, () =>
      prisma.branch.findMany({ where: { id: { in: [a.branchId, b.branchId] } } }),
    );
    expect(afterwards.map((x) => x.id)).toEqual([b.branchId]);
  });

  it('an API request is held to its own library even if a service forgets the filter', async () => {
    // Simulate the bug RLS is there for: the branch list stops filtering by library.
    const forget = vi.spyOn(app.get(BranchAccess), 'visibleWhere').mockReturnValue({});
    try {
      const res = await request(app.getHttpServer())
        .get('/api/branches')
        .set(bearer(a.token))
        .expect(200);
      expect((res.body as BranchSummary[]).map((x) => x.id)).toEqual([a.branchId]);
    } finally {
      forget.mockRestore();
    }
  });

  it('without a library (login, background jobs, platform admin) nothing is filtered', async () => {
    const both = await prisma.branch.findMany({
      where: { id: { in: [a.branchId, b.branchId] } },
    });
    expect(both).toHaveLength(2);
  });
});
