import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, Matches } from 'class-validator';

export class ManualEditPlatformDataDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: '月份格式应为 YYYY-MM' })
  month: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  revenue?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  refund?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  orders?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  adCost?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  logisticsCost?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  otherCost?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  withdrawal?: number;
}
