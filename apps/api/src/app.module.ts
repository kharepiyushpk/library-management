import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { BullModule } from '@nestjs/bullmq';
import { StorageModule } from '@nestjs/storage';
import { TenantInterceptor } from './common/tenant/tenant.interceptor.js';
import { validateEnv, type Env } from './config/env.js';
import { PrismaModule } from './database/prisma.module.js';
import { ActivityModule } from './modules/activity/activity.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { BranchesModule } from './modules/branches/branches.module.js';
import { FloorsModule } from './modules/floors/floors.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { PlansModule } from './modules/plans/plans.module.js';
import { ShiftsModule } from './modules/shifts/shifts.module.js';
import { FeesModule } from './modules/fees/fees.module.js';
import { AttendanceModule } from './modules/attendance/attendance.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { JobsModule } from './modules/jobs/jobs.module.js';
import { MessagingModule } from './modules/messaging/messaging.module.js';
import { createQueueOptions } from './modules/queue/queue.config.js';
import { createStorageOptions } from './modules/storage/storage.config.js';
import { StudentsModule } from './modules/students/students.module.js';
import { StaffModule } from './modules/staff/staff.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    StorageModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        createStorageOptions(config),
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        createQueueOptions(config),
    }),
    AuthModule,
    HealthModule,
    StaffModule,
    BranchesModule,
    FloorsModule,
    ShiftsModule,
    PlansModule,
    BookingsModule,
    StudentsModule,
    FeesModule,
    ActivityModule,
    MessagingModule,
    AttendanceModule,
    DashboardModule,
    ReportsModule,
    AdminModule,
    JobsModule,
  ],
  // Every handler runs as the signed-in user's library: row-level security in Postgres.
  providers: [{ provide: APP_INTERCEPTOR, useClass: TenantInterceptor }],
})
export class AppModule {}
