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
  bookingRequestSchema,
  changeSeatSchema,
  endBookingSchema,
  occupancyQuerySchema,
  swapSeatsSchema,
  type AuthUser,
  type Booking,
  type Occupancy,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { idParam } from '../../common/utils/ids.js';
import { BookingsService } from './bookings.service.js';

/** Everyone at the branch can allot and change seats (roles matrix); cancelling a booking is for the owner or a manager. */
@Controller()
@Roles('OWNER', 'MANAGER', 'STAFF')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post('students/:id/bookings')
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) studentId: string,
    @Body({ schema: bookingRequestSchema })
    body: z.output<typeof bookingRequestSchema>,
  ): Promise<Booking> {
    return this.bookings.create(user, studentId, body);
  }

  @Post('bookings/:id/change-seat')
  @HttpCode(HttpStatus.OK)
  changeSeat(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: changeSeatSchema }) body: z.output<typeof changeSeatSchema>,
  ): Promise<Booking> {
    return this.bookings.changeSeat(user, id, body.seatId, body.fromDate);
  }

  @Post('bookings/:id/swap')
  @HttpCode(HttpStatus.OK)
  swap(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: swapSeatsSchema }) body: z.output<typeof swapSeatsSchema>,
  ): Promise<Booking[]> {
    return this.bookings.swap(user, id, body.otherBookingId, body.fromDate);
  }

  @Post('bookings/:id/end')
  @HttpCode(HttpStatus.OK)
  end(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: endBookingSchema }) body: z.output<typeof endBookingSchema>,
  ): Promise<Booking> {
    return this.bookings.end(user, id, body.endDate);
  }

  @Post('bookings/:id/cancel')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<Booking> {
    return this.bookings.cancel(user, id);
  }

  @Get('branches/:id/occupancy')
  occupancy(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) branchId: string,
    @Query({ schema: occupancyQuerySchema })
    query: z.output<typeof occupancyQuerySchema>,
  ): Promise<Occupancy> {
    return this.bookings.occupancy(user, branchId, query);
  }
}
