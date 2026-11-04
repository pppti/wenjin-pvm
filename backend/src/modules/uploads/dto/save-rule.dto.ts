import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length } from 'class-validator';

export class SaveRuleDto {
  @IsIn(['ad', 'logistics', 'other', 'withdrawal', 'refund'])
  category: string;

  @IsString()
  @Length(1, 64)
  keyword: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  platformId?: number;
}
