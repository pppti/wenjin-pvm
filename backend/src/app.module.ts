import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AppConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { PlatformsModule } from './modules/platforms/platforms.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { SummaryModule } from './modules/summary/summary.module';
import { AlertModule } from './modules/alert/alert.module';
import { SimulationModule } from './modules/simulation/simulation.module';
import { SalaryModule } from './modules/salary/salary.module';
import { ReportModule } from './modules/report/report.module';
import { LogsModule } from './modules/logs/logs.module';
import { ShortCycleModule } from './modules/short-cycle/short-cycle.module';
import { ProductMonthlyModule } from './modules/product-monthly/product-monthly.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { OperationLogInterceptor } from './common/interceptors/operation-log.interceptor';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    AuthModule,
    UsersModule,
    RolesModule,
    PlatformsModule,
    UploadsModule,
    SummaryModule,
    AlertModule,
    SimulationModule,
    SalaryModule,
    ReportModule,
    LogsModule,
    ShortCycleModule,
    ProductMonthlyModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_INTERCEPTOR, useClass: OperationLogInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
