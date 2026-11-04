import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional } from 'class-validator';

export class SaveProductStandardDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  platformId?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  merchantCoupon?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  platformFeeRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  logisticsFee?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  adRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  adCost?: number;
}
