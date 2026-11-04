import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, Length, Matches } from 'class-validator';

export class CreateBaseCostDto {
  @Type(() => Number)
  @IsInt()
  platformId: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: '月份格式应为 YYYY-MM' })
  month: string;

  @IsString()
  @Length(1, 128, { message: '成本项名称不能为空' })
  name: string;

  @Type(() => Number)
  @IsNumber()
  amount: number;

  @IsOptional()
  @IsString()
  note?: string;
}
