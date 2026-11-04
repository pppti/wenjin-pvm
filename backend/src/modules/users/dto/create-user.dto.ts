import { IsArray, IsEmail, IsNumber, IsOptional, IsString, Length } from 'class-validator';

export class CreateUserDto {
  @IsString()
  @Length(3, 64, { message: '用户名长度需在 3~64 之间' })
  username: string;

  @IsString()
  @Length(6, 64, { message: '密码长度需在 6~64 之间' })
  password: string;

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
}
