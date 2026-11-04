import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Role } from '../../database/entities/role.entity';
import { Permission } from '../../database/entities/permission.entity';
import { RolePermission } from '../../database/entities/role-permission.entity';
import { User } from '../../database/entities/user.entity';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Permission) private readonly permissions: Repository<Permission>,
    @InjectRepository(RolePermission) private readonly rolePermissions: Repository<RolePermission>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async list() {
    const roles = await this.roles.find({ order: { id: 'ASC' } });
    const data: Array<Role & { permissionIds: number[] }> = [];
    for (const role of roles) {
      const rps = await this.rolePermissions.find({ where: { roleId: role.id } });
      data.push({ ...role, permissionIds: rps.map((r) => r.permissionId) });
    }
    return data;
  }

  async listPermissions() {
    return this.permissions.find({ order: { sortOrder: 'ASC' } });
  }

  async create(dto: CreateRoleDto) {
    const exists = await this.roles.findOne({ where: { code: dto.code } });
    if (exists) throw new BadRequestException('角色编码已存在');
    return this.roles.save(
      this.roles.create({ code: dto.code, name: dto.name, description: dto.description ?? null, isBuiltin: 0 }),
    );
  }

  async update(id: number, dto: UpdateRoleDto) {
    const role = await this.roles.findOne({ where: { id } });
    if (!role) throw new NotFoundException('角色不存在');
    await this.roles.update(id, dto);
    return this.roles.findOne({ where: { id } });
  }

  async remove(id: number) {
    const role = await this.roles.findOne({ where: { id } });
    if (!role) throw new NotFoundException('角色不存在');
    if (role.isBuiltin) throw new ForbiddenException('内置角色不可删除');

    const used = await this.users.count({ where: { roleId: id } });
    if (used > 0) throw new BadRequestException(`该角色下仍有 ${used} 个用户，无法删除`);

    await this.rolePermissions.delete({ roleId: id });
    await this.roles.delete(id);
    return { success: true };
  }

  async updatePermissions(roleId: number, permissionIds: number[]) {
    const role = await this.roles.findOne({ where: { id: roleId } });
    if (!role) throw new NotFoundException('角色不存在');

    await this.rolePermissions.delete({ roleId });
    const rows = permissionIds.map((permissionId) => ({ roleId, permissionId }));
    if (rows.length) await this.rolePermissions.save(rows);
    return { success: true };
  }
}
