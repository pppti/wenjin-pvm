import { Entity, PrimaryColumn } from 'typeorm';

@Entity('employee_platforms')
export class EmployeePlatform {
  @PrimaryColumn({ name: 'employee_id', type: 'bigint', unsigned: true })
  employeeId: number;

  @PrimaryColumn({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;
}
