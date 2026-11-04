import { Type } from 'class-transformer';
import { IsArray, IsIn, IsNumber, IsOptional, ValidateNested } from 'class-validator';

class ConfigItemDto {
  @Type(() => Number)
  @IsNumber()
  platformId: number;

  @IsOptional()
  @IsIn(['week', 'month'])
  dimension?: string = 'month';

  @IsOptional()
  @IsIn(['manual', 'suggested', 'reference'])
  source?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  salesGrossTarget?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  salesGrossWarning?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  salesGrossSevere?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  contributionTarget?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  contributionWarning?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  contributionSevere?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  netTarget?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  netWarning?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  netSevere?: number | null;
}

export class UpdateConfigsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfigItemDto)
  configs: ConfigItemDto[];
}

export class SuggestConfigsDto {
  /** 建议来源：history=过去3~6个月实际数据；product_mix=标准单品模型×预计销售结构 */
  @IsIn(['history', 'product_mix'])
  method: string;

  /** 缓冲百分点（如 5 表示警戒线=目标线-5pp、严重线=目标线-10pp），可编辑 */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  bufferWarning?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  bufferSevere?: number;
}
