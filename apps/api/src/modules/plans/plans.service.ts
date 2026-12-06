import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AuthUser,
  Plan as PlanDto,
  PlanDurationUnit,
} from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import { rethrowUniqueViolation } from '../../common/utils/prisma-errors.js';
import type { Plan, Shift } from '../../generated/prisma/client.js';
import { BranchAccess } from '../branches/branch-access.service.js';

export interface CreatePlanData {
  name: string;
  shiftId: string;
  durationUnit: PlanDurationUnit;
  durationCount: number;
  pricePaise: number;
  admissionFeePaise: number;
  securityDepositPaise: number;
  lockerFeePaise: number;
}

export type UpdatePlanData = Partial<CreatePlanData> & { isActive?: boolean };

const DUPLICATE_NAME = 'A plan with this name already exists in this branch';
const WITH_SHIFT = { shift: true } as const;

function toPlan(plan: Plan & { shift: Shift }): PlanDto {
  return {
    id: plan.id,
    branchId: plan.branchId,
    shiftId: plan.shiftId,
    shiftName: plan.shift.name,
    name: plan.name,
    durationUnit: plan.durationUnit,
    durationCount: plan.durationCount,
    pricePaise: plan.pricePaise,
    admissionFeePaise: plan.admissionFeePaise,
    securityDepositPaise: plan.securityDepositPaise,
    lockerFeePaise: plan.lockerFeePaise,
    isActive: plan.isActive,
  };
}

/** Plans and prices. Everyone at the branch can see them; only the owner sets them. */
@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
  ) {}

  async list(actor: AuthUser, branchId: string): Promise<PlanDto[]> {
    await this.access.require(actor, branchId, 'view');
    const plans = await this.prisma.plan.findMany({
      where: { branchId },
      orderBy: [
        { isActive: 'desc' },
        { shift: { sortOrder: 'asc' } },
        { durationUnit: 'asc' },
        { durationCount: 'asc' },
      ],
      include: WITH_SHIFT,
    });
    return plans.map(toPlan);
  }

  async create(
    actor: AuthUser,
    branchId: string,
    data: CreatePlanData,
  ): Promise<PlanDto> {
    await this.access.require(actor, branchId, 'owner');
    await this.assertShiftOfBranch(data.shiftId, branchId);
    try {
      const plan = await this.prisma.plan.create({
        data: { ...data, libraryId: actor.libraryId, branchId },
        include: WITH_SHIFT,
      });
      return toPlan(plan);
    } catch (error) {
      rethrowUniqueViolation(error, DUPLICATE_NAME);
    }
  }

  async update(
    actor: AuthUser,
    id: string,
    data: UpdatePlanData,
  ): Promise<PlanDto> {
    const current = await this.findPlan(actor, id);
    if (data.shiftId)
      await this.assertShiftOfBranch(data.shiftId, current.branchId);
    const unit = data.durationUnit ?? current.durationUnit;
    const count = data.durationCount ?? current.durationCount;
    if (count > (unit === 'DAY' ? 366 : 24)) {
      throw new BadRequestException('At most 366 days or 24 months');
    }
    try {
      const plan = await this.prisma.plan.update({
        where: { id },
        data,
        include: WITH_SHIFT,
      });
      return toPlan(plan);
    } catch (error) {
      rethrowUniqueViolation(error, DUPLICATE_NAME);
    }
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    await this.findPlan(actor, id);
    if (await this.prisma.booking.count({ where: { planId: id }, take: 1 })) {
      throw new ConflictException(
        'Students have been booked on this plan. Switch it off instead of deleting it.',
      );
    }
    await this.prisma.plan.delete({ where: { id } });
  }

  private async findPlan(actor: AuthUser, id: string): Promise<Plan> {
    const plan = await this.prisma.plan.findFirst({
      where: { id, libraryId: actor.libraryId },
    });
    if (!plan) throw new NotFoundException('Plan not found');
    await this.access.require(actor, plan.branchId, 'owner');
    return plan;
  }

  private async assertShiftOfBranch(
    shiftId: string,
    branchId: string,
  ): Promise<void> {
    const shift = await this.prisma.shift.findFirst({
      where: { id: shiftId, branchId },
    });
    if (!shift) throw new BadRequestException('Pick a shift of this branch');
  }
}
