import { IsArray, IsIn, IsNumber, IsOptional, IsString, Length } from 'class-validator';

export class CreateEmployeeDto {
  @IsString()
  @Length(1, 64)
  name: string;

  @IsOptional()
  @IsString()
  employeeNo?: string;

  /** 负责范围：all=全部平台 specific=指定平台 public=公司公共（不绑定销售平台） */
  @IsOptional()
  @IsIn(['all', 'specific', 'public'])
  scopeType?: string;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  platformIds?: number[];
}

export class UpdateEmployeeDto {
  @IsOptional()
  @IsString()
  @Length(1, 64)
  name?: string;

  @IsOptional()
  @IsString()
  employeeNo?: string;

  @IsOptional()
  @IsIn([0, 1])
  status?: number;

  @IsOptional()
  @IsIn(['all', 'specific', 'public'])
  scopeType?: string;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  platformIds?: number[];
}
