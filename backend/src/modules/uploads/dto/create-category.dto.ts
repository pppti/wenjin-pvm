import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length } from 'class-validator';

export class CreateCategoryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  platformId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  parentId?: number;

  @IsString()
  @Length(1, 64)
  name: string;

  @IsOptional()
  @IsIn(['income', 'expense', 'non_pnl'])
  type?: string;

  @IsOptional()
  @IsString()
  rollup?: string;
}
