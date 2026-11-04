import { IsArray, IsEmail, IsIn, IsNumber, IsOptional, IsString } from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  realName?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail({}, { message: '邮箱格式不正确' })
  email?: string;

  @IsOptional()
  @IsNumber()
  roleId?: number;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  platformIds?: number[];

  @IsOptional()
  @IsIn([0, 1])
  status?: number;
}
