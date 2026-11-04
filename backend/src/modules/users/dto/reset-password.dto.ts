import { IsString, Length } from 'class-validator';

export class ResetPasswordDto {
  @IsString()
  @Length(6, 64, { message: '密码长度需在 6~64 之间' })
  password: string;
}
