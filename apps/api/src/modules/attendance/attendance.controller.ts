import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  attendanceCheckSchema,
  attendanceDayQuerySchema,
  studentAttendanceQuerySchema,
  type AttendanceDay,
  type AuthUser,
  type CheckInResult,
  type StudentAttendance,
  type Visit,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { idParam } from '../../common/utils/ids.js';
import { AttendanceService } from './attendance.service.js';

/** Roles matrix: everyone at a branch marks attendance. */
@Controller()
@Roles('OWNER', 'MANAGER', 'STAFF')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Post('attendance/check-in')
  checkIn(
    @CurrentUser() user: AuthUser,
    @Body({ schema: attendanceCheckSchema })
    body: z.output<typeof attendanceCheckSchema>,
  ): Promise<CheckInResult> {
    return this.attendance.checkIn(user, body.studentId);
  }

  @Post('attendance/check-out')
  @HttpCode(HttpStatus.OK)
  checkOut(
    @CurrentUser() user: AuthUser,
    @Body({ schema: attendanceCheckSchema })
    body: z.output<typeof attendanceCheckSchema>,
  ): Promise<Visit> {
    return this.attendance.checkOut(user, body.studentId);
  }

  @Get('attendance')
  day(
    @CurrentUser() user: AuthUser,
    @Query({ schema: attendanceDayQuerySchema })
    query: z.output<typeof attendanceDayQuerySchema>,
  ): Promise<AttendanceDay> {
    return this.attendance.day(user, query);
  }

  @Get('students/:id/attendance')
  forStudent(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Query({ schema: studentAttendanceQuerySchema })
    query: z.output<typeof studentAttendanceQuerySchema>,
  ): Promise<StudentAttendance> {
    return this.attendance.forStudent(user, id, query.month);
  }
}
