import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from '../../database/entities/user.entity';
import { UserPlatform } from '../../database/entities/user-platform.entity';
import { Role } from '../../database/entities/role.entity';
import { ROLE_CODES } from '../../common/constants/roles.constant';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUserDto } from './dto/query-user.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserPlatform) private readonly userPlatforms: Repository<UserPlatform>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
  ) {}

  async list(query: QueryUserDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const qb = this.users
      .createQueryBuilder('u')
      .orderBy('u.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.keyword) {
      qb.where('u.username LIKE :kw OR u.real_name LIKE :kw OR u.phone LIKE :kw', {
        kw: `%${query.keyword}%`,
      });
    }

    const [list, total] = await qb.getManyAndCount();
    const roles = await this.roles.find();
    const roleMap = new Map(roles.map((r) => [r.id, r]));

    const data: any[] = [];
    for (const u of list) {
      const platformIds = (await this.userPlatforms.find({ where: { userId: u.id } })).map(
        (p) => p.platformId,
      );
      data.push({
        ...this.sanitize(u),
        roleName: roleMap.get(u.roleId ?? -1)?.name ?? null,
        platformIds,
      });
    }

    return { list: data, total, page, pageSize };
  }

  async create(dto: CreateUserDto) {
    const exists = await this.users.findOne({ where: { username: dto.username } });
    if (exists) throw new BadRequestException('用户名已存在');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.users.save(
      this.users.create({
        username: dto.username,
        passwordHash,
        realName: dto.realName ?? dto.username,
        phone: dto.phone ?? null,
        email: dto.email ?? null,
        roleId: dto.roleId ?? null,
        status: 1,
      }),
    );

    if (dto.platformIds?.length) await this.setUserPlatforms(user.id, dto.platformIds);
    return this.sanitize(user);
  }

  async detail(id: number) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('用户不存在');
    const platformIds = (await this.userPlatforms.find({ where: { userId: id } })).map(
      (p) => p.platformId,
    );
    return { ...this.sanitize(user), platformIds };
  }

  async update(id: number, dto: UpdateUserDto) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('用户不存在');

    const patch: Partial<User> = {};
    if (dto.realName !== undefined) patch.realName = dto.realName;
    if (dto.phone !== undefined) patch.phone = dto.phone || null;
    if (dto.email !== undefined) patch.email = dto.email || null;
    if (dto.roleId !== undefined) patch.roleId = dto.roleId;
    if (dto.status !== undefined) patch.status = dto.status;
    await this.users.update(id, patch);

    if (dto.platformIds) await this.setUserPlatforms(id, dto.platformIds);
    return this.detail(id);
  }

  async remove(id: number) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('用户不存在');

    const role = user.roleId ? await this.roles.findOne({ where: { id: user.roleId } }) : null;
    if (role?.code === ROLE_CODES.SUPER_ADMIN) {
      throw new ForbiddenException('不能删除超级管理员');
    }

    await this.users.softDelete(id);
    await this.userPlatforms.delete({ userId: id });
    return { success: true };
  }

  async resetPassword(id: number, password: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('用户不存在');
    const passwordHash = await bcrypt.hash(password, 10);
    await this.users.update(id, { passwordHash });
    return { success: true };
  }

  private async setUserPlatforms(userId: number, platformIds: number[]) {
    await this.userPlatforms.delete({ userId });
    const rows = platformIds.map((platformId) => ({ userId, platformId }));
    if (rows.length) await this.userPlatforms.save(rows);
  }

  private sanitize(user: User) {
    const { passwordHash, deletedAt, ...rest } = user;
    return rest;
  }
}
