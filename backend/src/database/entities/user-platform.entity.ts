import { Entity, PrimaryColumn } from 'typeorm';

@Entity('user_platforms')
export class UserPlatform {
  @PrimaryColumn({ name: 'user_id', type: 'bigint', unsigned: true })
  userId: number;

  @PrimaryColumn({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;
}
