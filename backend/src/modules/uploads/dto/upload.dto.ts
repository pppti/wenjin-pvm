import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches } from 'class-validator';

export class UploadDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  platformId?: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: '月份格式应为 YYYY-MM' })
  month: string;

  @IsOptional()
  @IsString()
  week?: string;

  @IsOptional()
  @IsIn(['summary', 'detail'], { message: 'recordType 应为 summary 或 detail' })
  recordType?: string = 'summary';
}
