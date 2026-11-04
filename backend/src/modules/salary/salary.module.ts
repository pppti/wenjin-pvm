import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SalaryController } from './salary.controller';
import { SalaryService } from './salary.service';
import { Employee } from '../../database/entities/employee.entity';
import { EmployeePlatform } from '../../database/entities/employee-platform.entity';
import { SalaryData } from '../../database/entities/salary-data.entity';
import { SalaryAllocation } from '../../database/entities/salary-allocation.entity';
import { SalaryChangeLog } from '../../database/entities/salary-change-log.entity';
import { Platform } from '../../database/entities/platform.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Employee, EmployeePlatform, SalaryData, SalaryAllocation, SalaryChangeLog, Platform]),
  ],
  controllers: [SalaryController],
  providers: [SalaryService],
  exports: [SalaryService],
})
export class SalaryModule {}
