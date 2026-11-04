import { IsOptional, IsString, Length } from 'class-validator';

export class CreateRoleDto {
  @IsString()
  @Length(2, 32, { message: '角色编码长度需在 2~32 之间' })
  code: string;

  @IsString()
  @Length(2, 64, { message: '角色名称长度需在 2~64 之间' })
  name: string;

  @IsOptional()
  @IsString()
  description?: string;
}
