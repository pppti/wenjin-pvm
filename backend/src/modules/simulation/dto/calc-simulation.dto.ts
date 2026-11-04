import { Type } from 'class-transformer';
import { IsArray, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min, ValidateNested } from 'class-validator';

class SimulationItemDto {
  @Type(() => Number)
  @IsInt()
  skuId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number = 1;
}

/** 测算时带入的费用项（可覆盖方案模板/平台费用库，本次临时调整） */
class FeeItemDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  calcType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  rate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsString()
  base?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  enabled?: number;
}

export class CalcSimulationDto {
  @IsOptional()
  @IsString()
  name?: string;

  @Type(() => Number)
  @IsInt()
  platformId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  ruleId?: number;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '活动日期格式应为 YYYY-MM-DD' })
  activityDate?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SimulationItemDto)
  items: SimulationItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FeeItemDto)
  feeItems?: FeeItemDto[];

  // ---- 天猫公式参数（可选，缺省从规则 extra.tmall 或默认值取）----
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) discount?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) commissionRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) followCoupon?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) fullReductionAmount?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) fullReductionThreshold?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) taobaoCoinsRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) growthServiceFee?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) installmentRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) pointsRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) yitaoRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) baseSoftwareRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) logisticsFee?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) adCost?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) adRate?: number;
}
