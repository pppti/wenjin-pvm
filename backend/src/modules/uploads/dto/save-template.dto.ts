import { Type } from 'class-transformer';
import { IsInt, IsObject, IsString, Length } from 'class-validator';

export class SaveTemplateDto {
  @Type(() => Number)
  @IsInt()
  platformId: number;

  @IsString()
  @Length(1, 128)
  name: string;

  @IsObject()
  mapping: Record<string, any>;
}
