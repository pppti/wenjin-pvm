import { Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Matches, ValidateNested } from 'class-validator';

export class SkuItemDto {
  @IsString()
  @Length(1, 64)
  sku: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  conversionFactor?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  cost?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  packingCost?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  processingFee?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  price?: number = 0;
}

export class CreateProductDto {
  @IsOptional()
  @IsString()
  @Length(1, 64)
  code?: string;

  @IsString()
  @Length(1, 128)
  name: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SkuItemDto)
  specs?: SkuItemDto[];
}

export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @Length(1, 64)
  code?: string;

  @IsOptional()
  @IsString()
  @Length(1, 128)
  name?: string;

  @IsOptional()
  @IsIn([0, 1])
  status?: number;
}

export class SaveSkuDto {
  @IsString()
  @Length(1, 64)
  sku: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  conversionFactor?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  cost?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  packingCost?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  processingFee?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  price?: number = 0;
}

/** 价格/成本版本保存：新数值 + 生效日期，不覆盖过去月份 */
export class SaveSkuPriceDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '生效日期格式应为 YYYY-MM-DD' })
  effectiveFrom: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  price?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  cost?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  packingCost?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  processingFee?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  platformId?: number;

  @IsOptional()
  @IsString()
  changeReason?: string;
}
