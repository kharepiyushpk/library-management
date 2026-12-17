import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '@nestjs/authentication';
import type { Response } from 'express';
import type { z } from 'zod';
import {
  studentImportSchema,
  type AuthUser,
  type ImportResult,
} from '@libms/shared';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { StudentImportService } from './student-import.service.js';

/** 1000 students fit in far less; the cap stops a wrong file early. */
const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** Bulk admission from Excel: owner and managers (it adds many students at once). */
@Controller('student-import')
@Roles('OWNER', 'MANAGER')
export class StudentImportController {
  constructor(private readonly importer: StudentImportService) {}

  @Get('template')
  async template(
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition':
        'attachment; filename="students-import-template.xlsx"',
    });
    return new StreamableFile(await this.importer.template());
  }

  /** Multipart: "file" (.xlsx), "branchId", "dryRun" ("true" = only check). */
  @Post()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: IMPORT_MAX_BYTES, files: 1 },
    }),
  )
  run(
    @CurrentUser() user: AuthUser,
    @Body({ schema: studentImportSchema })
    body: z.output<typeof studentImportSchema>,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ): Promise<ImportResult> {
    return this.importer.import(user, body, file);
  }
}
