import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';

class ManualExpenseItemDto {
  @IsString()
  @Length(1, 64)
  keyword: string;

  @Type(() => Number)
  @IsNumber()
  amount: number;

  @IsOptional()
  @IsIn(['ad', 'logistics', 'other', 'withdrawal'])
  type?: string;
}

export class ManualExpenseBatchDto {
  @Type(() => Number)
  @IsInt()
  platformId: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: '月份格式应为 YYYY-MM' })
  month: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ManualExpenseItemDto)
  items: ManualExpenseItemDto[];
}
