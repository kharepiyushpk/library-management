import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  duesQuerySchema,
  feeSettingsSchema,
  invoiceAdjustmentSchema,
  paymentsQuerySchema,
  recordPaymentSchema,
  voidSchema,
  type AuthUser,
  type DuePage,
  type FeeSettings,
  type Invoice,
  type Payment,
  type PaymentPage,
  type Receipt,
  type StudentFees,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { idParam } from '../../common/utils/ids.js';
import { MessagingService } from '../messaging/messaging.service.js';
import { FeesService } from './fees.service.js';

/**
 * Roles matrix: everyone at a branch records payments; late fees and discounts are for the owner
 * and managers (managers up to the owner's limit); voiding money is for the owner.
 */
@Controller()
@Roles('OWNER', 'MANAGER', 'STAFF')
export class FeesController {
  constructor(
    private readonly fees: FeesService,
    private readonly messaging: MessagingService,
  ) {}

  @Get('students/:id/fees')
  studentFees(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<StudentFees> {
    return this.fees.studentFees(user, id);
  }

  @Post('bookings/:id/invoice')
  createForBooking(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<Invoice> {
    return this.fees.createForBooking(user, id);
  }

  @Post('invoices/:id/payments')
  async recordPayment(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: recordPaymentSchema })
    body: z.output<typeof recordPaymentSchema>,
  ): Promise<Payment> {
    const payment = await this.fees.recordPayment(user, id, body);
    // The receipt on WhatsApp (if turned on); queued after the payment is saved, never failing it.
    await this.messaging.receipt(user, payment.id);
    return payment;
  }

  @Post('invoices/:id/discount')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(HttpStatus.OK)
  discount(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: invoiceAdjustmentSchema })
    body: z.output<typeof invoiceAdjustmentSchema>,
  ): Promise<Invoice> {
    return this.fees.addDiscount(user, id, body.amountPaise, body.reason);
  }

  @Post('invoices/:id/late-fee')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(HttpStatus.OK)
  lateFee(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: invoiceAdjustmentSchema })
    body: z.output<typeof invoiceAdjustmentSchema>,
  ): Promise<Invoice> {
    return this.fees.addLateFee(user, id, body.amountPaise, body.reason);
  }

  @Post('invoices/:id/void')
  @Roles('OWNER')
  @HttpCode(HttpStatus.OK)
  voidInvoice(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: voidSchema }) body: z.output<typeof voidSchema>,
  ): Promise<Invoice> {
    return this.fees.voidInvoice(user, id, body.reason);
  }

  @Post('payments/:id/void')
  @Roles('OWNER')
  @HttpCode(HttpStatus.OK)
  voidPayment(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: voidSchema }) body: z.output<typeof voidSchema>,
  ): Promise<Payment> {
    return this.fees.voidPayment(user, id, body.reason);
  }

  @Get('payments/:id/receipt')
  receipt(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<Receipt> {
    return this.fees.receipt(user, id);
  }

  @Get('payments')
  payments(
    @CurrentUser() user: AuthUser,
    @Query({ schema: paymentsQuerySchema })
    query: z.output<typeof paymentsQuerySchema>,
  ): Promise<PaymentPage> {
    return this.fees.payments(user, query);
  }

  @Get('dues')
  dues(
    @CurrentUser() user: AuthUser,
    @Query({ schema: duesQuerySchema }) query: z.output<typeof duesQuerySchema>,
  ): Promise<DuePage> {
    return this.fees.dues(user, query);
  }

  @Get('fees/settings')
  @Roles('OWNER', 'MANAGER')
  settings(@CurrentUser() user: AuthUser): Promise<FeeSettings> {
    return this.fees.settings(user);
  }

  @Patch('fees/settings')
  @Roles('OWNER')
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body({ schema: feeSettingsSchema })
    body: z.output<typeof feeSettingsSchema>,
  ): Promise<FeeSettings> {
    return this.fees.updateSettings(user, body);
  }
}
