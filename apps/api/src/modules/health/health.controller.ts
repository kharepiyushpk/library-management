import { Controller, Get, HttpCode, HttpStatus, Res } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import type { Response } from 'express';
import type { HealthResponse } from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  async check(
    @Res({ passthrough: true }) res: Response,
  ): Promise<HealthResponse> {
    let database: HealthResponse['database'] = 'up';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'down';
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return {
      status: database === 'up' ? 'ok' : 'error',
      database,
      time: new Date().toISOString(),
    };
  }
}
