import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';

class AllocationDto {
  @Type(() => Number)
  @IsInt()
  platformId: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  amount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  ratio?: number;
}

export class SaveSalaryDto {
  @Type(() => Number)
  @IsInt()
  employeeId: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: '月份格式应为 YYYY-MM' })
  month: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  baseSalary?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  commission?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  bonus?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  insurance?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  other?: number = 0;

  @IsOptional()
  @IsIn(['direct', 'manual', 'sales_ratio', 'profit_ratio', 'even', 'public'])
  allocationMethod?: string = 'manual';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  targetPlatformId?: number;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  platformIds?: number[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AllocationDto)
  allocations?: AllocationDto[];
}
