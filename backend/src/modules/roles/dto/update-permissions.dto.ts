import { IsArray, IsNumber } from 'class-validator';

export class UpdatePermissionsDto {
  @IsArray()
  @IsNumber({}, { each: true })
  permissionIds: number[];
}
