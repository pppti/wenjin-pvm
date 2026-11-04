/** 权限编码，与 schema.sql 中的种子数据保持一致 */
export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard:view',
  DASHBOARD_EXPORT: 'dashboard:export',
  PLATFORM_VIEW: 'platform:view',
  PLATFORM_MANAGE: 'platform:manage',
  UPLOAD_VIEW: 'upload:view',
  UPLOAD_CREATE: 'upload:create',
  SUMMARY_VIEW: 'summary:view',
  SALARY_VIEW: 'salary:view',
  SALARY_MANAGE: 'salary:manage',
  ALERT_VIEW: 'alert:view',
  ALERT_MANAGE: 'alert:manage',
  REPORT_VIEW: 'report:view',
  REPORT_EXPORT: 'report:export',
  USER_VIEW: 'user:view',
  USER_MANAGE: 'user:manage',
  ROLE_VIEW: 'role:view',
  ROLE_MANAGE: 'role:manage',
  LOG_VIEW: 'log:view',
  SETTING_MANAGE: 'setting:manage',
  COST_VIEW: 'cost:view',
  COST_MANAGE: 'cost:manage',
  SIMULATION_VIEW: 'simulation:view',
  SIMULATION_MANAGE: 'simulation:manage',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
