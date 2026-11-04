import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { SalaryService } from './salary.service';
import { CreateEmployeeDto, UpdateEmployeeDto } from './dto/employee.dto';
import { SaveSalaryDto } from './dto/salary.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions.constant';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

@Controller('salary')
export class SalaryController {
  constructor(private readonly salaryService: SalaryService) {}

  @Get('employees')
  @RequirePermissions(PERMISSIONS.SALARY_VIEW)
  listEmployees() {
    return this.salaryService.listEmployees();
  }

  @Post('employees')
  @RequirePermissions(PERMISSIONS.SALARY_MANAGE)
  createEmployee(@Body() dto: CreateEmployeeDto) {
    return this.salaryService.createEmployee(dto);
  }

  @Put('employees/:id')
  @RequirePermissions(PERMISSIONS.SALARY_MANAGE)
  updateEmployee(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateEmployeeDto) {
    return this.salaryService.updateEmployee(id, dto);
  }

  @Delete('employees/:id')
  @RequirePermissions(PERMISSIONS.SALARY_MANAGE)
  removeEmployee(@Param('id', ParseIntPipe) id: number) {
    return this.salaryService.removeEmployee(id);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.SALARY_VIEW)
  list(@Query('month') month: string) {
    return this.salaryService.listSalary(month);
  }

  @Get('summary')
  @RequirePermissions(PERMISSIONS.SALARY_VIEW)
  summary(@Query('month') month: string) {
    return this.salaryService.summary(month);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.SALARY_MANAGE)
  save(@Body() dto: SaveSalaryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.salaryService.saveSalary(dto, user);
  }

  @Get(':id/changes')
  @RequirePermissions(PERMISSIONS.SALARY_VIEW)
  changes(@Param('id', ParseIntPipe) id: number) {
    return this.salaryService.listSalaryChanges(id);
  }

  @Post('batch-copy')
  @RequirePermissions(PERMISSIONS.SALARY_MANAGE)
  batchCopy(@Body() dto: { fromMonth: string; toMonth: string }) {
    return this.salaryService.batchCopySalary(dto.fromMonth, dto.toMonth);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.SALARY_MANAGE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.salaryService.removeSalary(id);
  }
}
