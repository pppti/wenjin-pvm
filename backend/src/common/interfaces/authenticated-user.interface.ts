export interface AuthenticatedUser {
  userId: number;
  username: string;
  realName: string | null;
  roleCode: string;
  permissions: string[];
  /** 数据权限：可见的平台 ID 列表 */
  platformIds: number[];
}
