import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { Response } from 'express';
import { z } from 'zod';
import {
  REPORT_KINDS,
  reportQuerySchema,
  type AuthUser,
  type Report,
  type ReportKind,
} from '@libms/shared';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { reportToXlsx } from './report-xlsx.js';
import { ReportsService } from './reports.service.js';

const kindParam = z.enum(REPORT_KINDS);
type ReportQuery = z.output<typeof reportQuerySchema>;

/** Reports for the owner and managers (staff see today's collection on the overview only). */
@Controller('reports')
@Roles('OWNER', 'MANAGER')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get(':kind')
  get(
    @CurrentUser() user: AuthUser,
    @Param('kind', { schema: kindParam }) kind: ReportKind,
    @Query({ schema: reportQuerySchema }) query: ReportQuery,
  ): Promise<Report> {
    return this.reports.build(user, kind, query);
  }

  /** The same report as an Excel (.xlsx) download. */
  @Get(':kind/export')
  async export(
    @CurrentUser() user: AuthUser,
    @Param('kind', { schema: kindParam }) kind: ReportKind,
    @Query({ schema: reportQuerySchema }) query: ReportQuery,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const report = await this.reports.build(user, kind, query);
    const file = await reportToXlsx(report);
    const period =
      report.from === report.to ? report.to : `${report.from}-to-${report.to}`;
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${kind}-report-${period}.xlsx"`,
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(file);
  }
}
