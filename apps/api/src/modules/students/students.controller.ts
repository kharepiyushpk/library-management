import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
  type StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '@nestjs/authentication';
import { serveFile } from '@nestjs/storage';
import type { Request, Response } from 'express';
import {
  ID_PROOF_MAX_BYTES,
  PHOTO_MAX_BYTES,
  createStudentSchema,
  listStudentsQuerySchema,
  setStudentStatusSchema,
  updateStudentSchema,
  type AuthUser,
  type Student,
  type StudentPage,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { idParam } from '../../common/utils/ids.js';
import { StudentsService, type StudentFileKind } from './students.service.js';

/** The part of a Multer upload the service needs. */
type UploadedPart = { buffer: Buffer; size: number };

/** Multer keeps the upload in memory (files are small) and stops reading past the limit with a 413. */
const upload = (maxBytes: number) =>
  FileInterceptor('file', { limits: { fileSize: maxBytes, files: 1 } });

/** Every role at the branch can admit and edit students (roles matrix); deleting one is for the owner. */
@Controller('students')
@Roles('OWNER', 'MANAGER', 'STAFF')
export class StudentsController {
  constructor(private readonly students: StudentsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: listStudentsQuerySchema })
    query: z.output<typeof listStudentsQuerySchema>,
  ): Promise<StudentPage> {
    return this.students.list(user, query);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createStudentSchema })
    body: z.output<typeof createStudentSchema>,
  ): Promise<Student> {
    return this.students.create(user, body);
  }

  @Get(':id')
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<Student> {
    return this.students.get(user, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updateStudentSchema })
    body: z.output<typeof updateStudentSchema>,
  ): Promise<Student> {
    return this.students.update(user, id, body);
  }

  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  setStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: setStudentStatusSchema })
    body: z.output<typeof setStudentStatusSchema>,
  ): Promise<Student> {
    return this.students.setStatus(user, id, body.status);
  }

  @Delete(':id')
  @Roles('OWNER')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<void> {
    await this.students.remove(user, id);
  }

  @Put(':id/photo')
  @UseInterceptors(upload(PHOTO_MAX_BYTES))
  uploadPhoto(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @UploadedFile() file: UploadedPart | undefined,
  ): Promise<Student> {
    return this.students.saveFile(user, id, 'photo', file);
  }

  @Put(':id/id-proof')
  @UseInterceptors(upload(ID_PROOF_MAX_BYTES))
  uploadIdProof(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @UploadedFile() file: UploadedPart | undefined,
  ): Promise<Student> {
    return this.students.saveFile(user, id, 'id-proof', file);
  }

  @Get(':id/photo')
  photo(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    return this.serve(user, id, 'photo', req, res);
  }

  @Get(':id/id-proof')
  idProof(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    return this.serve(user, id, 'id-proof', req, res);
  }

  @Delete(':id/photo')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removePhoto(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<void> {
    await this.students.removeFile(user, id, 'photo');
  }

  @Delete(':id/id-proof')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeIdProof(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<void> {
    await this.students.removeFile(user, id, 'id-proof');
  }

  /** Streams a private file to a signed-in user of the branch; never cached by proxies. */
  private async serve(
    user: AuthUser,
    id: string,
    kind: StudentFileKind,
    req: Request,
    res: Response,
  ) {
    const { key, name } = await this.students.fileKey(user, id, kind);
    return serveFile(this.students.storage, key, {
      req,
      res,
      disposition: 'inline',
      filename: name,
      cacheControl: 'private, no-store',
    });
  }
}
