import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsObject, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CreateRuleDto {
  @IsString()
  @Length(1, 128)
  name: string;

  @Type(() => Number)
  @IsInt()
  platformId: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  commissionRate?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  adRate?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  logisticsFee?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  discount?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  otherFee?: number = 0;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) shopCoupon?: number = 0;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) platformCoupon?: number = 0;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) platformSubsidyRate?: number = 0;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) techServiceRate?: number = 0;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) giftCost?: number = 0;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) packingFee?: number = 0;

  @IsOptional()
  @IsObject()
  extra?: Record<string, any>;
}

export class UpdateRuleDto {
  @IsOptional()
  @IsString()
  @Length(1, 128)
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  platformId?: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) commissionRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) adRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) logisticsFee?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) discount?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) otherFee?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) shopCoupon?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) platformCoupon?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) platformSubsidyRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) techServiceRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) giftCost?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) packingFee?: number;

  @IsOptional()
  @IsObject()
  extra?: Record<string, any>;
}
