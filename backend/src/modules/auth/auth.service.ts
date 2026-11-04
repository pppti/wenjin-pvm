import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from '../../database/entities/user.entity';
import { Role } from '../../database/entities/role.entity';
import { Permission } from '../../database/entities/permission.entity';
import { RolePermission } from '../../database/entities/role-permission.entity';
import { UserPlatform } from '../../database/entities/user-platform.entity';
import { Platform } from '../../database/entities/platform.entity';
import { LoginLog } from '../../database/entities/login-log.entity';
import { ROLE_CODES } from '../../common/constants/roles.constant';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { JwtPayload } from '../../common/interfaces/jwt-payload.interface';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Permission) private readonly permissions: Repository<Permission>,
    @InjectRepository(RolePermission) private readonly rolePermissions: Repository<RolePermission>,
    @InjectRepository(UserPlatform) private readonly userPlatforms: Repository<UserPlatform>,
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    @InjectRepository(LoginLog) private readonly loginLogs: Repository<LoginLog>,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const usernameExists = await this.users.findOne({ where: { username: dto.username } });
    if (usernameExists) throw new BadRequestException('用户名已存在');
    if (dto.phone) {
      const phoneExists = await this.users.findOne({ where: { phone: dto.phone } });
      if (phoneExists) throw new BadRequestException('手机号已存在');
    }

    const viewerRole = await this.roles.findOne({ where: { code: ROLE_CODES.VIEWER } });
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.users.save(
      this.users.create({
        username: dto.username,
        passwordHash,
        realName: dto.realName ?? dto.username,
        phone: dto.phone ?? null,
        email: dto.email ?? null,
        roleId: viewerRole?.id ?? null,
        status: 1,
      }),
    );
    return this.sanitize(user);
  }

  async login(dto: LoginDto, ip?: string, userAgent?: string) {
    const user = await this.users.findOne({ where: { username: dto.username } });
    const ok = user ? await bcrypt.compare(dto.password, user.passwordHash) : false;

    if (!user || !ok) {
      await this.recordLogin(dto.username, 'fail', '用户名或密码错误', ip, userAgent, user?.id ?? null);
      throw new UnauthorizedException('用户名或密码错误');
    }
    if (user.status !== 1) {
      await this.recordLogin(dto.username, 'fail', '账号已禁用', ip, userAgent, user.id);
      throw new UnauthorizedException('账号已被禁用');
    }

    await this.recordLogin(dto.username, 'success', null, ip, userAgent, user.id);
    await this.users.update(user.id, { lastLoginAt: new Date() });

    const tokens = this.issueTokens(user);
    const auth = await this.loadAuthUser(user.id);
    return { ...tokens, user: this.sanitize(user), auth };
  }

  async refresh(refreshToken: string) {
    try {
      const payload = this.jwtService.verify<JwtPayload>(refreshToken);
      if (payload.type !== 'refresh') throw new Error('invalid token type');
      const user = await this.users.findOne({ where: { id: payload.sub } });
      if (!user || user.status !== 1) throw new Error('invalid user');
      return this.issueTokens(user);
    } catch {
      throw new UnauthorizedException('刷新令牌无效');
    }
  }

  async me(user: AuthenticatedUser) {
    return user;
  }

  /** 加载用户权限上下文（供 JwtStrategy 与登录响应使用） */
  async loadAuthUser(userId: number): Promise<AuthenticatedUser | null> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user || user.status !== 1) return null;

    const role = user.roleId ? await this.roles.findOne({ where: { id: user.roleId } }) : null;
    const roleCode = role?.code ?? ROLE_CODES.VIEWER;

    let permissions: string[] = [];
    let platformIds: number[] = [];

    if (roleCode === ROLE_CODES.SUPER_ADMIN) {
      permissions = (await this.permissions.find()).map((p) => p.code);
      platformIds = (await this.platforms.find()).map((p) => p.id);
    } else {
      permissions = role ? await this.getPermissionCodes(role.id) : [];
      const seesAllPlatforms = roleCode === ROLE_CODES.ADMIN || roleCode === ROLE_CODES.FINANCE;
      platformIds = seesAllPlatforms
        ? (await this.platforms.find()).map((p) => p.id)
        : (await this.userPlatforms.find({ where: { userId } })).map((r) => r.platformId);
    }

    return {
      userId: user.id,
      username: user.username,
      realName: user.realName,
      roleCode,
      permissions,
      platformIds,
    };
  }

  private async getPermissionCodes(roleId: number): Promise<string[]> {
    const rps = await this.rolePermissions.find({ where: { roleId } });
    if (!rps.length) return [];
    const perms = await this.permissions.findBy({ id: In(rps.map((r) => r.permissionId)) });
    return perms.map((p) => p.code);
  }

  private issueTokens(user: User) {
    const payload: JwtPayload = { sub: user.id, username: user.username };
    const accessToken = this.jwtService.sign({ ...payload, type: 'access' });
    const refreshToken = this.jwtService.sign(
      { ...payload, type: 'refresh' },
      { expiresIn: this.config.get<string>('jwt.refreshExpiresIn') },
    );
    return { accessToken, refreshToken };
  }

  private async recordLogin(
    username: string,
    status: 'success' | 'fail',
    message: string | null,
    ip?: string,
    userAgent?: string,
    userId?: number | null,
  ) {
    await this.loginLogs.save(
      this.loginLogs.create({
        userId: userId ?? null,
        username,
        ip: ip ?? null,
        userAgent: userAgent ?? null,
        status,
        message,
      }),
    );
  }

  private sanitize(user: User) {
    const { passwordHash, deletedAt, ...rest } = user;
    return rest;
  }
}
