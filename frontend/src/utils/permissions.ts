import { useAuthStore } from '../store/auth';

/** 判断当前用户是否拥有某权限编码（超管直接放行） */
export function hasPermission(code?: string): boolean {
  if (!code) return true;
  const user = useAuthStore.getState().user;
  if (!user) return false;
  if (user.roleCode === 'super_admin') return true;
  return user.permissions.includes(code);
}
