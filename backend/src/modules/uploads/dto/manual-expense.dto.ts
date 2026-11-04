import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Matches } from 'class-validator';

export class ManualExpenseDto {
  @Type(() => Number)
  @IsInt()
  platformId: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: '月份格式应为 YYYY-MM' })
  month: string;

  @IsString()
  @Length(1, 64, { message: '关键词不能为空' })
  keyword: string;

  @Type(() => Number)
  @IsNumber()
  amount: number;

  /** 可选：显式指定类型，覆盖关键词自动归类 */
  @IsOptional()
  @IsIn(['ad', 'logistics', 'other', 'withdrawal'], { message: 'type 应为 ad/logistics/other/withdrawal' })
  type?: string;

  @IsOptional()
  @IsString()
  note?: string;
}
