-- ============================================================
--  问金pvm 数据库初始化脚本
--  目标: MySQL 8.0+   字符集: utf8mb4   引擎: InnoDB
--  用法: mysql -u root -p < schema.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS `wenjin_pvm`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `wenjin_pvm`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------------
-- 1. 平台表 platforms
-- ------------------------------------------------------------------
CREATE TABLE `platforms` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code`       VARCHAR(32)  NOT NULL COMMENT '平台编码 pinduoduo/tmall/douyin/xiaohongshu',
  `name`       VARCHAR(64)  NOT NULL COMMENT '平台名称 拼多多/天猫/抖音/小红书',
  `status`     TINYINT      NOT NULL DEFAULT 1 COMMENT '状态 1启用 0停用',
  `sort_order` INT          NOT NULL DEFAULT 0 COMMENT '排序',
  `icon`       VARCHAR(255) NULL COMMENT '图标地址',
  `config`     JSON         NULL COMMENT '字段映射等扩展配置',
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_platforms_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='电商平台';

-- ------------------------------------------------------------------
-- 2. 角色表 roles
-- ------------------------------------------------------------------
CREATE TABLE `roles` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code`        VARCHAR(32)  NOT NULL COMMENT '角色编码 super_admin/admin/finance/operation/viewer',
  `name`        VARCHAR(64)  NOT NULL COMMENT '角色名称',
  `description` VARCHAR(255) NULL,
  `is_builtin`  TINYINT      NOT NULL DEFAULT 0 COMMENT '是否内置角色 1是 0否',
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_roles_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='角色';

-- ------------------------------------------------------------------
-- 3. 权限表 permissions
-- ------------------------------------------------------------------
CREATE TABLE `permissions` (
  `id`        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `parent_id` BIGINT UNSIGNED NULL COMMENT '父权限，用于菜单树',
  `name`      VARCHAR(64)  NOT NULL COMMENT '权限名称',
  `code`      VARCHAR(64)  NOT NULL COMMENT '权限编码，如 dashboard:view',
  `type`      VARCHAR(16)  NOT NULL DEFAULT 'api' COMMENT '类型 menu/api/action',
  `route`     VARCHAR(128) NULL COMMENT '前端路由，菜单权限用',
  `sort_order` INT          NOT NULL DEFAULT 0,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_permissions_code` (`code`),
  KEY `idx_permissions_parent` (`parent_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='权限';

-- ------------------------------------------------------------------
-- 4. 角色-权限关联表 role_permissions
-- ------------------------------------------------------------------
CREATE TABLE `role_permissions` (
  `role_id`       BIGINT UNSIGNED NOT NULL,
  `permission_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`role_id`, `permission_id`),
  KEY `idx_rp_permission` (`permission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='角色-权限关联';

-- ------------------------------------------------------------------
-- 5. 用户表 users
-- ------------------------------------------------------------------
CREATE TABLE `users` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username`      VARCHAR(64)  NOT NULL COMMENT '用户名',
  `password_hash` VARCHAR(255) NOT NULL COMMENT 'bcrypt 密码哈希',
  `real_name`     VARCHAR(64)  NULL COMMENT '真实姓名',
  `phone`         VARCHAR(32)  NULL,
  `email`         VARCHAR(128) NULL,
  `role_id`       BIGINT UNSIGNED NULL COMMENT '角色',
  `status`        TINYINT      NOT NULL DEFAULT 1 COMMENT '状态 1正常 0禁用',
  `last_login_at` DATETIME     NULL,
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at`    DATETIME     NULL COMMENT '软删除',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_username` (`username`),
  UNIQUE KEY `uk_users_phone` (`phone`),
  KEY `idx_users_role` (`role_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户';

-- ------------------------------------------------------------------
-- 6. 用户-平台授权表 user_platforms（数据权限）
-- ------------------------------------------------------------------
CREATE TABLE `user_platforms` (
  `user_id`     BIGINT UNSIGNED NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`user_id`, `platform_id`),
  KEY `idx_up_platform` (`platform_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户-平台授权（数据权限）';

-- ------------------------------------------------------------------
-- 7. 上传记录表 upload_records
-- ------------------------------------------------------------------
CREATE TABLE `upload_records` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL COMMENT '平台',
  `month`       CHAR(7)      NOT NULL COMMENT '月份 YYYY-MM',
  `week`        VARCHAR(16)  NULL COMMENT '周次 YYYY-Www',
  `file_name`   VARCHAR(255) NOT NULL COMMENT '原始文件名',
  `file_url`    VARCHAR(500) NULL COMMENT '文件地址(OSS/本地)',
  `file_type`   VARCHAR(16)  NOT NULL DEFAULT 'excel' COMMENT 'excel/csv',
  `record_type` VARCHAR(16)  NOT NULL DEFAULT 'summary' COMMENT 'summary总账/detail明细',
  `status`      VARCHAR(16)  NOT NULL DEFAULT 'parsing' COMMENT 'parsing/success/failed',
  `row_count`   INT          NOT NULL DEFAULT 0,
  `error_msg`   TEXT         NULL,
  `uploaded_by` BIGINT UNSIGNED NULL COMMENT '上传人',
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_upload_platform_month` (`platform_id`, `month`),
  KEY `idx_upload_uploader` (`uploaded_by`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='账单上传记录';

-- ------------------------------------------------------------------
-- 8. 销售数据表 sales_data
-- ------------------------------------------------------------------
CREATE TABLE `sales_data` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `upload_id`       BIGINT UNSIGNED NULL COMMENT '来源上传记录',
  `platform_id`     BIGINT UNSIGNED NOT NULL,
  `month`           CHAR(7)     NOT NULL COMMENT 'YYYY-MM',
  `week`            VARCHAR(16) NULL COMMENT 'YYYY-Www',
  `revenue`         DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '销售收入',
  `refund`          DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '退款金额',
  `net_revenue`     DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '净收入 = revenue - refund',
  `orders`          INT         NOT NULL DEFAULT 0 COMMENT '订单数',
  `avg_order_value` DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '客单价',
  `created_at`      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sales_platform_month` (`platform_id`, `month`),
  KEY `idx_sales_upload` (`upload_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='销售数据';

-- ------------------------------------------------------------------
-- 9. 支出数据表 expense_data
-- ------------------------------------------------------------------
CREATE TABLE `expense_data` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `upload_id`      BIGINT UNSIGNED NULL,
  `platform_id`    BIGINT UNSIGNED NOT NULL,
  `month`          CHAR(7)     NOT NULL,
  `week`           VARCHAR(16) NULL,
  `total_expense`  DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '总支出',
  `ad_cost`        DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '投流费用',
  `logistics_cost` DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '物流费用',
  `other_cost`     DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '其他费用(佣金/技服费/罚款)',
  `withdrawal`     DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '提现金额（不计入支出）',
  `created_at`     DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_expense_platform_month` (`platform_id`, `month`),
  KEY `idx_expense_upload` (`upload_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='支出数据';

-- ------------------------------------------------------------------
-- 10. 营销人员表 employees
-- ------------------------------------------------------------------
CREATE TABLE `employees` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`        VARCHAR(64)  NOT NULL COMMENT '姓名',
  `employee_no` VARCHAR(32)  NULL COMMENT '工号',
  `status`      TINYINT      NOT NULL DEFAULT 1 COMMENT '1在职 0离职',
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='营销人员';

-- ------------------------------------------------------------------
-- 11. 人员-平台关联表 employee_platforms
-- ------------------------------------------------------------------
CREATE TABLE `employee_platforms` (
  `employee_id` BIGINT UNSIGNED NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`employee_id`, `platform_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='营销人员-平台关联';

-- ------------------------------------------------------------------
-- 12. 工资表 salary_data
-- ------------------------------------------------------------------
CREATE TABLE `salary_data` (
  `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `employee_id`  BIGINT UNSIGNED NOT NULL,
  `month`        CHAR(7)     NOT NULL COMMENT 'YYYY-MM',
  `base_salary`  DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '基本工资',
  `commission`   DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '提成',
  `bonus`        DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '奖金',
  `insurance`    DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '社保',
  `other`        DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '其他',
  `total`        DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '实发合计',
  `created_at`   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_salary_employee_month` (`employee_id`, `month`),
  KEY `idx_salary_month` (`month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='工资';

-- ------------------------------------------------------------------
-- 13. 工资分摊表 salary_allocations
-- ------------------------------------------------------------------
CREATE TABLE `salary_allocations` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `salary_id`     BIGINT UNSIGNED NOT NULL,
  `platform_id`   BIGINT UNSIGNED NOT NULL,
  `amount`        DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '分摊金额',
  `ratio`         DECIMAL(8,4)  NOT NULL DEFAULT 0 COMMENT '分摊比例 0~1',
  `method`        VARCHAR(16)   NOT NULL DEFAULT 'manual' COMMENT 'manual/sales_ratio/profit_ratio',
  PRIMARY KEY (`id`),
  KEY `idx_alloc_salary` (`salary_id`),
  KEY `idx_alloc_platform` (`platform_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='工资平台分摊';

-- ------------------------------------------------------------------
-- 14. 警戒线配置表 profit_config
-- ------------------------------------------------------------------
CREATE TABLE `profit_config` (
  `id`                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id`        BIGINT UNSIGNED NULL COMMENT '平台，NULL=全局默认',
  `dimension`          VARCHAR(16) NOT NULL DEFAULT 'month' COMMENT 'week/month',
  `gross_margin_line`  DECIMAL(6,4) NOT NULL DEFAULT 0 COMMENT '毛利率警戒线 0.20=20%',
  `net_margin_line`    DECIMAL(6,4) NOT NULL DEFAULT 0 COMMENT '净利率警戒线',
  `severe_gross_line`  DECIMAL(6,4) NULL COMMENT '毛利率严重警戒线(红)',
  `severe_net_line`    DECIMAL(6,4) NULL COMMENT '净利率严重警戒线(红)',
  `updated_at`         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_profit_config` (`platform_id`, `dimension`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='毛利率/净利率警戒线配置';

-- ------------------------------------------------------------------
-- 15. 预警记录表 alert_records
-- ------------------------------------------------------------------
CREATE TABLE `alert_records` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `month`       CHAR(7)     NOT NULL,
  `week`        VARCHAR(16) NULL,
  `metric`      VARCHAR(16) NOT NULL COMMENT 'gross_margin/net_margin',
  `value`       DECIMAL(18,4) NOT NULL COMMENT '实际值',
  `threshold`   DECIMAL(18,4) NOT NULL COMMENT '警戒线',
  `level`       VARCHAR(16) NOT NULL COMMENT 'normal/warning/severe',
  `created_at`  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_alert_platform_month` (`platform_id`, `month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='预警记录';

-- ------------------------------------------------------------------
-- 16. 汇总缓存表 summaries（定时任务计算结果）
-- ------------------------------------------------------------------
CREATE TABLE `summaries` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id`     BIGINT UNSIGNED NOT NULL,
  `dimension`       VARCHAR(16) NOT NULL COMMENT 'week/month',
  `period`          VARCHAR(16) NOT NULL COMMENT 'YYYY-MM 或 YYYY-Www',
  `revenue`         DECIMAL(18,2) NOT NULL DEFAULT 0,
  `refund`          DECIMAL(18,2) NOT NULL DEFAULT 0,
  `net_revenue`     DECIMAL(18,2) NOT NULL DEFAULT 0,
  `ad_cost`         DECIMAL(18,2) NOT NULL DEFAULT 0,
  `logistics_cost`  DECIMAL(18,2) NOT NULL DEFAULT 0,
  `other_cost`      DECIMAL(18,2) NOT NULL DEFAULT 0,
  `salary_cost`     DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '工资分摊',
  `gross_profit`    DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '毛利',
  `net_profit`      DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '净利',
  `gross_margin`    DECIMAL(18,4) NOT NULL DEFAULT 0,
  `net_margin`      DECIMAL(18,4) NOT NULL DEFAULT 0,
  `computed_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_summary` (`platform_id`, `dimension`, `period`),
  KEY `idx_summary_period` (`period`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='汇总结果缓存';

-- ------------------------------------------------------------------
-- 17. 操作日志表 operation_logs
-- ------------------------------------------------------------------
CREATE TABLE `operation_logs` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    BIGINT UNSIGNED NULL,
  `action`     VARCHAR(64)  NOT NULL COMMENT '操作动作',
  `module`     VARCHAR(64)  NOT NULL COMMENT '模块',
  `detail`     TEXT         NULL,
  `ip`         VARCHAR(64)  NULL,
  `user_agent` VARCHAR(255) NULL,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_oplog_user` (`user_id`),
  KEY `idx_oplog_time` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='操作日志';

-- ------------------------------------------------------------------
-- 18. 登录日志表 login_logs
-- ------------------------------------------------------------------
CREATE TABLE `login_logs` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    BIGINT UNSIGNED NULL,
  `username`   VARCHAR(64)  NOT NULL,
  `ip`         VARCHAR(64)  NULL,
  `user_agent` VARCHAR(255) NULL,
  `status`     VARCHAR(16)  NOT NULL DEFAULT 'success' COMMENT 'success/fail',
  `message`    VARCHAR(255) NULL,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_loginlog_user` (`user_id`),
  KEY `idx_loginlog_time` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='登录日志';

-- ------------------------------------------------------------------
-- 19. 产品基础成本表 base_costs
-- ------------------------------------------------------------------
CREATE TABLE `base_costs` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL COMMENT '平台',
  `month`       CHAR(7)      NOT NULL COMMENT 'YYYY-MM',
  `name`        VARCHAR(128) NOT NULL COMMENT '成本项名称（自定义内容）',
  `amount`      DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '金额/价格',
  `note`        VARCHAR(255) NULL,
  `created_by`  BIGINT UNSIGNED NULL,
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_basecost_platform_month` (`platform_id`, `month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='产品基础成本';

-- ------------------------------------------------------------------
-- 20. 数据完整状态表 data_status
-- ------------------------------------------------------------------
CREATE TABLE `data_status` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id`   BIGINT UNSIGNED NOT NULL,
  `month`         CHAR(7)      NOT NULL,
  `has_sales`     TINYINT      NOT NULL DEFAULT 0 COMMENT '是否已上传销售数据',
  `has_ad`        TINYINT      NOT NULL DEFAULT 0 COMMENT '是否已上传投流数据',
  `has_logistics` TINYINT      NOT NULL DEFAULT 0 COMMENT '是否已上传物流数据',
  `has_other`     TINYINT      NOT NULL DEFAULT 0 COMMENT '是否已上传其他费用',
  `updated_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_datastatus` (`platform_id`, `month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='数据上传完整状态';

-- ------------------------------------------------------------------
-- 21. 产品表 products
-- ------------------------------------------------------------------
CREATE TABLE `products` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`        VARCHAR(128) NOT NULL,
  `spec`        VARCHAR(64)  NULL COMMENT '规格',
  `cost`        DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '成本价',
  `price`       DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '售价',
  `platform_id` BIGINT UNSIGNED NULL COMMENT '平台，NULL=通用',
  `status`      TINYINT      NOT NULL DEFAULT 1,
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='产品';

-- ------------------------------------------------------------------
-- 22. 测算规则表 simulation_rules
-- ------------------------------------------------------------------
CREATE TABLE `simulation_rules` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`            VARCHAR(128) NOT NULL,
  `platform_id`     BIGINT UNSIGNED NOT NULL,
  `commission_rate` DECIMAL(8,4)  NOT NULL DEFAULT 0 COMMENT '平台佣金率 0~1',
  `ad_rate`         DECIMAL(8,4)  NOT NULL DEFAULT 0 COMMENT '投流费率 0~1',
  `logistics_fee`   DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '单件物流费',
  `discount`        DECIMAL(8,4)  NOT NULL DEFAULT 1 COMMENT '活动折扣 0~1',
  `other_fee`       DECIMAL(18,2) NOT NULL DEFAULT 0 COMMENT '单件其他费用',
  `extra`           JSON          NULL COMMENT '自定义规则扩展',
  `created_by`      BIGINT UNSIGNED NULL,
  `created_at`      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='活动测算规则';

-- ------------------------------------------------------------------
-- 23. 测算记录表 simulations
-- ------------------------------------------------------------------
CREATE TABLE `simulations` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`              VARCHAR(128) NOT NULL,
  `platform_id`       BIGINT UNSIGNED NOT NULL,
  `rule_id`           BIGINT UNSIGNED NULL,
  `rule_snapshot`     JSON          NULL COMMENT '规则快照',
  `total_revenue`     DECIMAL(18,2) NOT NULL DEFAULT 0,
  `total_cost`        DECIMAL(18,2) NOT NULL DEFAULT 0,
  `total_gross_profit` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `total_gross_margin` DECIMAL(18,4) NOT NULL DEFAULT 0,
  `alert_level`       VARCHAR(16)   NOT NULL DEFAULT 'normal',
  `created_by`        BIGINT UNSIGNED NULL,
  `created_at`        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='测算记录';

-- ------------------------------------------------------------------
-- 24. 测算明细表 simulation_items
-- ------------------------------------------------------------------
CREATE TABLE `simulation_items` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `simulation_id` BIGINT UNSIGNED NOT NULL,
  `product_id`    BIGINT UNSIGNED NULL,
  `product_name`  VARCHAR(128) NULL,
  `spec`          VARCHAR(64)  NULL,
  `quantity`      INT          NOT NULL DEFAULT 1,
  `cost`          DECIMAL(18,2) NOT NULL DEFAULT 0,
  `price`         DECIMAL(18,2) NOT NULL DEFAULT 0,
  `revenue`       DECIMAL(18,2) NOT NULL DEFAULT 0,
  `gross_profit`  DECIMAL(18,2) NOT NULL DEFAULT 0,
  `gross_margin`  DECIMAL(18,4) NOT NULL DEFAULT 0,
  `alert_level`   VARCHAR(16)  NOT NULL DEFAULT 'normal',
  PRIMARY KEY (`id`),
  KEY `idx_simitem_sim` (`simulation_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='测算明细';

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
--  种子数据
-- ============================================================

-- 平台
INSERT INTO `platforms` (`code`, `name`, `status`, `sort_order`) VALUES
  ('pinduoduo', '拼多多', 1, 1),
  ('tmall',     '天猫',   1, 2),
  ('douyin',    '抖音',   1, 3),
  ('xiaohongshu','小红书', 1, 4);

-- 角色
INSERT INTO `roles` (`code`, `name`, `description`, `is_builtin`) VALUES
  ('super_admin', '超级管理员', '全部权限，可管理用户/角色/平台/警戒线', 1),
  ('admin',       '管理员',     '上传数据、查看全部平台、改部分配置', 1),
  ('finance',     '财务',       '上传账单、查看利润/工资/汇总', 1),
  ('operation',   '运营',       '查看并上传被授权平台数据', 1),
  ('viewer',      '普通查看',   '只读查看总看板与被授权平台', 1);

-- 权限（type: menu=菜单 api=接口 action=操作）
INSERT INTO `permissions` (`code`, `name`, `type`, `route`, `sort_order`) VALUES
  ('dashboard:view',   '总看板查看',   'menu', '/dashboard',   100),
  ('dashboard:export', '看板导出',     'action', NULL,         101),
  ('platform:view',    '平台详情查看', 'menu', '/platform',    200),
  ('platform:manage',  '平台管理',     'menu', '/platform-manage', 210),
  ('upload:view',      '上传记录查看', 'menu', '/upload',      300),
  ('upload:create',    '账单上传',     'action', NULL,         301),
  ('summary:view',     '汇总查看',     'menu', '/summary',     400),
  ('salary:view',      '工资查看',     'menu', '/salary',      500),
  ('salary:manage',    '工资管理',     'action', NULL,         501),
  ('alert:view',       '警戒线查看',   'menu', '/alert',       600),
  ('alert:manage',     '警戒线设置',   'action', NULL,         601),
  ('report:view',      '报表查看',     'menu', '/report',      700),
  ('report:export',    '报表导出',     'action', NULL,         701),
  ('user:view',        '用户查看',     'menu', '/user',        800),
  ('user:manage',      '用户管理',     'action', NULL,         801),
  ('role:view',        '角色查看',     'menu', '/role',        810),
  ('role:manage',      '角色管理',     'action', NULL,         811),
  ('log:view',         '日志查看',     'menu', '/log',         900),
  ('setting:manage',   '系统设置',     'menu', '/setting',     1000);

-- 超级管理员：拥有全部权限
INSERT INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id FROM `roles` r, `permissions` p
WHERE r.code = 'super_admin';

-- 财务：看板/平台/上传/汇总/工资查看/警戒线查看/报表查看+导出
INSERT INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id FROM `roles` r, `permissions` p
WHERE r.code = 'finance'
  AND p.code IN ('dashboard:view','dashboard:export','platform:view',
                 'upload:view','upload:create','summary:view',
                 'salary:view','alert:view','report:view','report:export');

-- 运营：看板/被授权平台/上传
INSERT INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id FROM `roles` r, `permissions` p
WHERE r.code = 'operation'
  AND p.code IN ('dashboard:view','platform:view','upload:view','upload:create','summary:view');

-- 普通查看：仅看板/平台详情
INSERT INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id FROM `roles` r, `permissions` p
WHERE r.code = 'viewer'
  AND p.code IN ('dashboard:view','platform:view');

-- 默认警戒线（示例值，与需求文档一致）
INSERT INTO `profit_config` (`platform_id`, `dimension`, `gross_margin_line`, `net_margin_line`, `severe_gross_line`, `severe_net_line`)
SELECT id, 'month', 0.20, 0.08, 0.10, 0.03 FROM `platforms` WHERE `code` = 'pinduoduo'
UNION ALL SELECT id, 'month', 0.25, 0.10, 0.15, 0.05 FROM `platforms` WHERE `code` = 'tmall'
UNION ALL SELECT id, 'month', 0.30, 0.12, 0.20, 0.06 FROM `platforms` WHERE `code` = 'douyin'
UNION ALL SELECT id, 'month', 0.28, 0.10, 0.18, 0.05 FROM `platforms` WHERE `code` = 'xiaohongshu';

-- 说明：初始超级管理员账号由后端首次启动时创建（密码经 bcrypt 加密，来自 .env 的 ADMIN_USERNAME/ADMIN_PASSWORD）。
