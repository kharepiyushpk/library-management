import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { StorageModule } from '@nestjs/storage';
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
  ],
})
export class AppModule {}
