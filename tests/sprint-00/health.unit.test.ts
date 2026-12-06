import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { HealthController } from '../../apps/api/src/modules/health/health.controller.js';
import type { PrismaService } from '../../apps/api/src/database/prisma.service.js';

function fakeResponse() {
  const status = vi.fn();
  return { res: { status } as unknown as Response, status };
}

describe('HealthController', () => {
  it('reports ok when the database answers', async () => {
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]) };
    const controller = new HealthController(prisma as unknown as PrismaService);
    const { res, status } = fakeResponse();

    const body = await controller.check(res);

    expect(body.status).toBe('ok');
    expect(body.database).toBe('up');
    expect(status).not.toHaveBeenCalled();
  });

  it('reports 503 when the database is down', async () => {
    const prisma = { $queryRaw: vi.fn().mockRejectedValue(new Error('connection refused')) };
    const controller = new HealthController(prisma as unknown as PrismaService);
    const { res, status } = fakeResponse();

    const body = await controller.check(res);

    expect(body).toMatchObject({ status: 'error', database: 'down' });
    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
  });
});
