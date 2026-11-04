import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsObject, IsOptional, IsString } from 'class-validator';

export class ConfirmUploadDto {
  @Type(() => Number)
  @IsInt()
  uploadId: number;

  /** 要导入的工作表名（多 sheet 时指定，默认第一个） */
  @IsOptional()
  @IsString()
  sheetName?: string;

  /** 字段映射：{ revenue: '销售收入', refund: '退款金额', platform: '平台', ... } */
  @IsObject()
  mapping: Record<string, string>;

  /** 是否覆盖该平台该月已有数据，默认 true */
  @IsOptional()
  @IsBoolean()
  overwrite?: boolean = true;
}
