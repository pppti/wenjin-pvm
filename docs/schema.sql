-- ============================================================
--  问金pvm 数据库初始化脚本（自动生成，来自 TypeORM 实体）
--  目标: MySQL 8.0+   字符集: utf8mb4   引擎: InnoDB
-- ============================================================

CREATE DATABASE IF NOT EXISTS `wenjin_pvm` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `wenjin_pvm`;
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- users
CREATE TABLE `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(64) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `real_name` VARCHAR(64) NULL,
  `phone` VARCHAR(32) NULL,
  `email` VARCHAR(128) NULL,
  `role_id` BIGINT UNSIGNED NULL,
  `status` TINYINT NOT NULL DEFAULT 1,
  `last_login_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- user_platforms
CREATE TABLE `user_platforms` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`user_id`, `platform_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- upload_templates
CREATE TABLE `upload_templates` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `name` VARCHAR(128) NOT NULL,
  `mapping` JSON NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- upload_records
CREATE TABLE `upload_records` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NULL,
  `month` VARCHAR(7) NOT NULL,
  `week` VARCHAR(16) NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `file_hash` VARCHAR(64) NULL,
  `file_url` VARCHAR(500) NULL,
  `file_type` VARCHAR(16) NOT NULL DEFAULT 'excel',
  `record_type` VARCHAR(16) NOT NULL DEFAULT 'summary',
  `compute_status` VARCHAR(16) NOT NULL DEFAULT 'formal',
  `detected_type` VARCHAR(32) NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'parsing',
  `row_count` INT NOT NULL DEFAULT 0,
  `error_msg` TEXT NULL,
  `uploaded_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- summaries
CREATE TABLE `summaries` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `dimension` VARCHAR(16) NOT NULL,
  `period` VARCHAR(16) NOT NULL,
  `revenue` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `refund` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `net_revenue` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `ad_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `logistics_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `other_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `salary_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `gross_profit` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `net_profit` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `gross_margin` DECIMAL(18,4) NOT NULL DEFAULT 0,
  `net_margin` DECIMAL(18,4) NOT NULL DEFAULT 0,
  `computed_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_69f81fad1c7af97963d73a8270` ON `summaries` (`period`);

-- standard_flows
CREATE TABLE `standard_flows` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `batch_id` BIGINT UNSIGNED NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `shop` VARCHAR(64) NULL,
  `month` VARCHAR(7) NOT NULL,
  `occur_time` VARCHAR(32) NULL,
  `flow_no` VARCHAR(64) NULL,
  `order_no` VARCHAR(64) NULL,
  `sub_order_no` VARCHAR(64) NULL,
  `direction` VARCHAR(16) NULL,
  `raw_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `std_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `raw_type` VARCHAR(64) NULL,
  `description` VARCHAR(255) NULL,
  `remark` VARCHAR(255) NULL,
  `category_l1` VARCHAR(64) NULL,
  `category_l2` VARCHAR(64) NULL,
  `category_l3` VARCHAR(64) NULL,
  `in_pnl` TINYINT NOT NULL DEFAULT 1,
  `is_transfer` TINYINT NOT NULL DEFAULT 0,
  `is_matched` TINYINT NOT NULL DEFAULT 0,
  `match_method` VARCHAR(32) NULL,
  `match_confidence` VARCHAR(16) NULL,
  `source_row_no` INT NULL,
  `source_sheet` VARCHAR(64) NULL,
  `record_key` VARCHAR(64) NULL,
  `source_file_role` VARCHAR(32) NULL,
  `exclusion_reason` VARCHAR(255) NULL,
  `rule_version` INT NULL,
  `voided` TINYINT NOT NULL DEFAULT 0,
  `voided_by` BIGINT UNSIGNED NULL,
  `voided_at` DATETIME NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `updated_by` BIGINT UNSIGNED NULL,
  `updated_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_fce07188305f90ddb103a4689d` ON `standard_flows` (`order_no`);
CREATE INDEX `IDX_11c79a4fe843c6abc2276efd78` ON `standard_flows` (`flow_no`);
CREATE INDEX `IDX_2de0cdcbb28fa33bfb26e075f7` ON `standard_flows` (`platform_id`, `month`);

-- standard_categories
CREATE TABLE `standard_categories` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(64) NOT NULL,
  `l1` VARCHAR(32) NOT NULL,
  `l2` VARCHAR(64) NOT NULL,
  `direction` VARCHAR(16) NOT NULL DEFAULT 'both',
  `in_revenue` TINYINT NOT NULL DEFAULT 0,
  `in_refund` TINYINT NOT NULL DEFAULT 0,
  `in_ad` TINYINT NOT NULL DEFAULT 0,
  `in_logistics` TINYINT NOT NULL DEFAULT 0,
  `in_other` TINYINT NOT NULL DEFAULT 0,
  `in_expense` TINYINT NOT NULL DEFAULT 0,
  `in_profit` TINYINT NOT NULL DEFAULT 1,
  `enabled` TINYINT NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- sku_price_versions
CREATE TABLE `sku_price_versions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `sku_id` BIGINT UNSIGNED NOT NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `effective_from` VARCHAR(10) NOT NULL,
  `effective_to` VARCHAR(10) NULL,
  `price` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `packing_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `processing_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `change_reason` VARCHAR(255) NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_d8c66f859719a2ce1748e73cf8` ON `sku_price_versions` (`sku_id`, `effective_from`);

-- sku_aliases
CREATE TABLE `sku_aliases` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NULL,
  `platform_sku` VARCHAR(64) NOT NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `sku_id` BIGINT UNSIGNED NULL,
  `platform_product_name` VARCHAR(255) NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'mapped',
  `ignoreReason` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_fa11eaa59ca4baa896acec58be` ON `sku_aliases` (`sku_id`);
CREATE INDEX `IDX_998a2c97f6ead4d0469180d45d` ON `sku_aliases` (`platform_id`, `platform_sku`);

-- sku_ad_costs
CREATE TABLE `sku_ad_costs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month` VARCHAR(7) NOT NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `sku_id` BIGINT UNSIGNED NULL,
  `platform_name` VARCHAR(64) NULL,
  `product_name` VARCHAR(128) NULL,
  `sku` VARCHAR(64) NULL,
  `account` VARCHAR(64) NULL,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `note` VARCHAR(255) NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'confirmed',
  `source` VARCHAR(16) NOT NULL DEFAULT 'manual',
  `voided` TINYINT NOT NULL DEFAULT 0,
  `batch_id` BIGINT UNSIGNED NULL,
  `file_hash` VARCHAR(64) NULL,
  `updated_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_9189c02eb919b14be30e6ed87c` ON `sku_ad_costs` (`sku_id`);
CREATE INDEX `IDX_476bafb3afeec37737eefcaef5` ON `sku_ad_costs` (`month`, `platform_id`);

-- sku_ad_cost_corrections
CREATE TABLE `sku_ad_cost_corrections` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `sku_ad_cost_id` BIGINT UNSIGNED NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `sku_id` BIGINT UNSIGNED NULL,
  `account` VARCHAR(64) NULL,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `before_json` TEXT NULL,
  `reason` VARCHAR(128) NULL,
  `note` VARCHAR(255) NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_e16831753be0fd54d7d01ad85e` ON `sku_ad_cost_corrections` (`month`);
CREATE INDEX `IDX_a1f7544bb17b4686d3bbe7d900` ON `sku_ad_cost_corrections` (`sku_ad_cost_id`);

-- simulations
CREATE TABLE `simulations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(128) NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `rule_id` BIGINT UNSIGNED NULL,
  `rule_snapshot` JSON NULL,
  `total_revenue` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `total_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `total_gross_profit` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `total_gross_margin` DECIMAL(18,4) NOT NULL DEFAULT 0,
  `alertLevel` VARCHAR(16) NOT NULL DEFAULT 'normal',
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- simulation_rules
CREATE TABLE `simulation_rules` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(128) NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `commission_rate` DECIMAL(8,4) NOT NULL DEFAULT 0,
  `ad_rate` DECIMAL(8,4) NOT NULL DEFAULT 0,
  `logistics_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `discount` DECIMAL(8,4) NOT NULL DEFAULT 1,
  `other_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `shop_coupon` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `platform_coupon` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `platform_subsidy_rate` DECIMAL(8,4) NOT NULL DEFAULT 0,
  `tech_service_rate` DECIMAL(8,4) NOT NULL DEFAULT 0,
  `gift_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `packing_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `extra` JSON NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- simulation_items
CREATE TABLE `simulation_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `simulation_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `product_name` VARCHAR(128) NULL,
  `spec` VARCHAR(64) NULL,
  `quantity` INT NOT NULL DEFAULT 1,
  `cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `price` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `revenue` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `gross_profit` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `gross_margin` DECIMAL(18,4) NOT NULL DEFAULT 0,
  `alertLevel` VARCHAR(16) NOT NULL DEFAULT 'normal',
  `detail` JSON NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- short_cycle_uploads
CREATE TABLE `short_cycle_uploads` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `period_start` VARCHAR(10) NOT NULL,
  `period_end` VARCHAR(10) NOT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `file_hash` VARCHAR(64) NULL,
  `file_url` VARCHAR(255) NULL,
  `file_type` VARCHAR(16) NOT NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `ad_file_kind` VARCHAR(16) NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'success',
  `row_count` INT NOT NULL DEFAULT 0,
  `added_count` INT NOT NULL DEFAULT 0,
  `updated_count` INT NOT NULL DEFAULT 0,
  `unchanged_count` INT NOT NULL DEFAULT 0,
  `uploaded_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- short_cycle_orders
CREATE TABLE `short_cycle_orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `period_start` VARCHAR(10) NOT NULL,
  `period_end` VARCHAR(10) NOT NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `online_order_no` VARCHAR(128) NOT NULL,
  `sku` VARCHAR(64) NULL,
  `product_name` VARCHAR(255) NULL,
  `quantity` INT NOT NULL DEFAULT 0,
  `seller_received` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `buyer_paid` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `product_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `order_refund_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `order_time` VARCHAR(32) NULL,
  `unique_key` VARCHAR(64) NOT NULL,
  `batch_id` BIGINT UNSIGNED NULL,
  `voided` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_e7ee065aca65d79bfe7aac354f` ON `short_cycle_orders` (`period_start`, `period_end`, `platform_id`);

-- short_cycle_no_ad
CREATE TABLE `short_cycle_no_ad` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `period_start` VARCHAR(10) NOT NULL,
  `period_end` VARCHAR(10) NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `confirmed_by` BIGINT UNSIGNED NULL,
  `note` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_ca4697a0c3e0313b44a56a6ec6` ON `short_cycle_no_ad` (`period_start`, `period_end`, `platform_id`, `product_id`);

-- short_cycle_logistics
CREATE TABLE `short_cycle_logistics` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `period_start` VARCHAR(10) NOT NULL,
  `period_end` VARCHAR(10) NOT NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `source` VARCHAR(16) NOT NULL DEFAULT 'manual',
  `status` VARCHAR(16) NOT NULL DEFAULT 'confirmed',
  `note` VARCHAR(255) NULL,
  `batch_id` BIGINT UNSIGNED NULL,
  `voided` TINYINT NOT NULL DEFAULT 0,
  `updated_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_1aa5e46f972f18d724794a7577` ON `short_cycle_logistics` (`period_start`, `period_end`, `platform_id`);

-- short_cycle_ad_costs
CREATE TABLE `short_cycle_ad_costs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `period_start` VARCHAR(10) NOT NULL,
  `period_end` VARCHAR(10) NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `product_name` VARCHAR(255) NULL,
  `account` VARCHAR(64) NULL,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `source` VARCHAR(16) NOT NULL DEFAULT 'manual',
  `status` VARCHAR(16) NOT NULL DEFAULT 'confirmed',
  `note` VARCHAR(255) NULL,
  `batch_id` BIGINT UNSIGNED NULL,
  `voided` TINYINT NOT NULL DEFAULT 0,
  `updated_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_a8939089a5f1521d3bab4beaa5` ON `short_cycle_ad_costs` (`period_start`, `period_end`, `platform_id`);

-- short_cycle_ad_corrections
CREATE TABLE `short_cycle_ad_corrections` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ad_cost_id` BIGINT UNSIGNED NOT NULL,
  `period_start` VARCHAR(10) NOT NULL,
  `period_end` VARCHAR(10) NOT NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `before_json` TEXT NULL,
  `reason` VARCHAR(128) NULL,
  `note` VARCHAR(255) NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_7359868ad164c89124113bd95f` ON `short_cycle_ad_corrections` (`period_start`, `period_end`);
CREATE INDEX `IDX_4bd6a0e4d97fade18aedb2d652` ON `short_cycle_ad_corrections` (`ad_cost_id`);

-- sales_reconciliations
CREATE TABLE `sales_reconciliations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `erp_revenue` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `erp_refund` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `erp_orders` INT NOT NULL DEFAULT 0,
  `bill_revenue` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `bill_refund` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `bill_orders` INT NOT NULL DEFAULT 0,
  `confirmed_revenue` DECIMAL(18,2) NULL,
  `confirmed_refund` DECIMAL(18,2) NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'pending',
  `adjust_reason` TEXT NULL,
  `adjust_log` TEXT NULL,
  `adjusted_by` BIGINT UNSIGNED NULL,
  `adjusted_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_c2282d3b619bddc1097b312719` ON `sales_reconciliations` (`month`);

-- sales_data
CREATE TABLE `sales_data` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `upload_id` BIGINT UNSIGNED NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `month` VARCHAR(7) NOT NULL,
  `week` VARCHAR(16) NULL,
  `revenue` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `refund` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `net_revenue` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `orders` INT NOT NULL DEFAULT 0,
  `avg_order_value` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_d1e975ddb9c90a63aada5ed6b8` ON `sales_data` (`platform_id`, `month`);

-- salary_data
CREATE TABLE `salary_data` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `employee_id` BIGINT UNSIGNED NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `base_salary` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `commission` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `bonus` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `insurance` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `other` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `total` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `source` VARCHAR(64) NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- salary_change_logs
CREATE TABLE `salary_change_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `salary_id` BIGINT UNSIGNED NOT NULL,
  `employee_id` BIGINT UNSIGNED NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `before_total` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `after_total` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `before_detail` TEXT NULL,
  `after_detail` TEXT NULL,
  `operator_id` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_be6c8cff27ec9ecc4a293f2784` ON `salary_change_logs` (`salary_id`);

-- salary_allocations
CREATE TABLE `salary_allocations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `salary_id` BIGINT UNSIGNED NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `ratio` DECIMAL(8,4) NOT NULL DEFAULT 0,
  `method` VARCHAR(16) NOT NULL DEFAULT 'manual',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- roles
CREATE TABLE `roles` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(32) NOT NULL,
  `name` VARCHAR(64) NOT NULL,
  `description` VARCHAR(255) NULL,
  `is_builtin` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- role_permissions
CREATE TABLE `role_permissions` (
  `role_id` BIGINT UNSIGNED NOT NULL,
  `permission_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`role_id`, `permission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- reconciliation_verifications
CREATE TABLE `reconciliation_verifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `trigger_month` VARCHAR(7) NOT NULL,
  `status` VARCHAR(24) NOT NULL,
  `matched_count` INT NOT NULL DEFAULT 0,
  `unmatched_count` INT NOT NULL DEFAULT 0,
  `diff_count` INT NOT NULL DEFAULT 0,
  `unconfirmed_diff_count` INT NOT NULL DEFAULT 0,
  `cross_amount_diff` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `rule_version` INT NULL,
  `source_batch` VARCHAR(255) NULL,
  `executed_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_98e259e46a2bd7bfa3122de1df` ON `reconciliation_verifications` (`platform_id`, `month`);

-- reconciliation_diff_confirmations
CREATE TABLE `reconciliation_diff_confirmations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month` VARCHAR(7) NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `external_order_no` VARCHAR(64) NOT NULL,
  `diff_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `reason` VARCHAR(64) NULL,
  `note` VARCHAR(255) NULL,
  `confirmed_by` BIGINT UNSIGNED NULL,
  `confirmed_at` DATETIME NULL,
  `rule_version` INT NULL,
  `source_batch` VARCHAR(128) NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_d49e1d485c2fbf3e4d8988131a` ON `reconciliation_diff_confirmations` (`month`, `platform_id`);

-- profit_config
CREATE TABLE `profit_config` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NULL,
  `dimension` VARCHAR(16) NOT NULL DEFAULT 'month',
  `sales_gross_target` DECIMAL(6,4) NULL,
  `sales_gross_warning` DECIMAL(6,4) NULL,
  `sales_gross_severe` DECIMAL(6,4) NULL,
  `contribution_target` DECIMAL(6,4) NULL,
  `contribution_warning` DECIMAL(6,4) NULL,
  `contribution_severe` DECIMAL(6,4) NULL,
  `net_target` DECIMAL(6,4) NULL,
  `net_warning` DECIMAL(6,4) NULL,
  `net_severe` DECIMAL(6,4) NULL,
  `confirmed` TINYINT NOT NULL DEFAULT 0,
  `source` VARCHAR(32) NULL,
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- products
CREATE TABLE `products` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(64) NULL,
  `name` VARCHAR(128) NOT NULL,
  `spec` VARCHAR(64) NULL,
  `cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `price` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `packing_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `platform_id` BIGINT UNSIGNED NULL,
  `gross_margin_line` DECIMAL(6,4) NULL,
  `net_margin_line` DECIMAL(6,4) NULL,
  `status` TINYINT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- product_standards
CREATE TABLE `product_standards` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `sku_id` BIGINT UNSIGNED NOT NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `merchant_coupon` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `platform_fee_rate` DECIMAL(8,4) NOT NULL DEFAULT 0,
  `logistics_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `ad_rate` DECIMAL(8,4) NOT NULL DEFAULT 0,
  `ad_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- product_skus
CREATE TABLE `product_skus` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `sku` VARCHAR(64) NOT NULL,
  `name` VARCHAR(64) NULL,
  `conversion_factor` INT NOT NULL DEFAULT 1,
  `cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `packing_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `processing_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `price` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `status` TINYINT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_16be3a181f2e1cb3e506f3b3bc` ON `product_skus` (`sku`);
CREATE INDEX `IDX_e684b596b9ec2474335e769526` ON `product_skus` (`product_id`);

-- product_monthly_order_batches
CREATE TABLE `product_monthly_order_batches` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month` VARCHAR(7) NOT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `file_hash` VARCHAR(64) NULL,
  `batch_note` VARCHAR(255) NULL,
  `row_count` INT NOT NULL DEFAULT 0,
  `uploaded_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- product_monthly_orders
CREATE TABLE `product_monthly_orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `batch_id` BIGINT UNSIGNED NULL,
  `month` VARCHAR(7) NOT NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `internal_order_no` VARCHAR(64) NULL,
  `online_order_no` VARCHAR(64) NULL,
  `sub_order_no` VARCHAR(64) NULL,
  `order_time` VARCHAR(32) NULL,
  `ship_date` VARCHAR(32) NULL,
  `product_name` VARCHAR(255) NULL,
  `sku` VARCHAR(64) NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `quantity` INT NOT NULL DEFAULT 0,
  `seller_received` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `buyer_paid` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `refund_status` VARCHAR(32) NULL,
  `refund_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `count_sales` TINYINT NOT NULL DEFAULT 1,
  `source_file` VARCHAR(255) NULL,
  `source_sheet` VARCHAR(64) NULL,
  `source_row_no` INT NULL,
  `unique_key` VARCHAR(32) NULL,
  `voided` TINYINT NOT NULL DEFAULT 0,
  `updated_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_56c8198b5fbc10988a3e2cfde6` ON `product_monthly_orders` (`batch_id`);
CREATE INDEX `IDX_901d981a729921b6ab8cc5c543` ON `product_monthly_orders` (`month`, `product_id`);
CREATE INDEX `IDX_4ece256745a7c8e78edd85d65c` ON `product_monthly_orders` (`month`, `platform_id`);

-- product_monthly_ad_batches
CREATE TABLE `product_monthly_ad_batches` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month` VARCHAR(7) NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `file_hash` VARCHAR(64) NULL,
  `batch_note` VARCHAR(255) NULL,
  `no_ad` TINYINT NOT NULL DEFAULT 0,
  `uploaded_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- product_monthly_ad_costs
CREATE TABLE `product_monthly_ad_costs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `batch_id` BIGINT UNSIGNED NULL,
  `month` VARCHAR(7) NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `product_name` VARCHAR(255) NULL,
  `account` VARCHAR(64) NULL,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `sales_amount` DECIMAL(18,2) NULL,
  `source` VARCHAR(16) NOT NULL DEFAULT 'file',
  `status` VARCHAR(16) NOT NULL DEFAULT 'confirmed',
  `voided` TINYINT NOT NULL DEFAULT 0,
  `note` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_139c80e4257a7c760a411eef71` ON `product_monthly_ad_costs` (`batch_id`);
CREATE INDEX `IDX_8c2608edfec657a73ace6bc40e` ON `product_monthly_ad_costs` (`month`, `platform_id`);

-- product_monthly_mappings
CREATE TABLE `product_monthly_mappings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NULL,
  `raw_sku` VARCHAR(64) NULL,
  `raw_product_name` VARCHAR(255) NULL,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `sku_id` BIGINT UNSIGNED NULL,
  `confirmed_by` BIGINT UNSIGNED NULL,
  `confirmed_at` DATETIME NULL,
  `rule_version` INT NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_11c2ec9b95ec6f4bf949a8e52a` ON `product_monthly_mappings` (`platform_id`, `raw_sku`);

-- product_monthly_adjustments
CREATE TABLE `product_monthly_adjustments` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month` VARCHAR(7) NOT NULL,
  `order_id` BIGINT UNSIGNED NULL,
  `ad_cost_id` BIGINT UNSIGNED NULL,
  `field` VARCHAR(64) NULL,
  `before_value` VARCHAR(255) NULL,
  `after_value` VARCHAR(255) NULL,
  `reason` VARCHAR(255) NULL,
  `operator_id` BIGINT UNSIGNED NULL,
  `source_batch` VARCHAR(128) NULL,
  `source_row_no` INT NULL,
  `rule_version` INT NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_545d2cc3f0c668d6cea5adac62` ON `product_monthly_adjustments` (`month`);

-- product_monthly_results
CREATE TABLE `product_monthly_results` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month` VARCHAR(7) NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `order_count` INT NOT NULL DEFAULT 0,
  `sales_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `ad_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `ad_sales_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `refund_order_count` INT NOT NULL DEFAULT 0,
  `refund_rate` DECIMAL(18,4) NOT NULL DEFAULT 0,
  `quantity` INT NOT NULL DEFAULT 0,
  `avg_order_value` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `ad_rate` DECIMAL(18,4) NOT NULL DEFAULT 0,
  `ad_effect_note` VARCHAR(255) NULL,
  `snapshot` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_624eda310ddb8bfaca01cd660a` ON `product_monthly_results` (`month`, `platform_id`, `product_id`);

-- product_cost_history
CREATE TABLE `product_cost_history` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `unit_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `packing_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `effective_from` VARCHAR(10) NULL,
  `effective_to` VARCHAR(10) NULL,
  `enabled` TINYINT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_1c4960562cb07bbd95f060fed3` ON `product_cost_history` (`product_id`, `effective_from`);

-- platforms
CREATE TABLE `platforms` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(32) NOT NULL,
  `name` VARCHAR(64) NOT NULL,
  `status` TINYINT NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `icon` VARCHAR(255) NULL,
  `config` JSON NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- platform_fee_templates
CREATE TABLE `platform_fee_templates` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `name` VARCHAR(64) NOT NULL,
  `calc_type` VARCHAR(32) NOT NULL DEFAULT 'percent_trade',
  `rate` DECIMAL(10,4) NOT NULL DEFAULT 0,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `base` VARCHAR(32) NULL,
  `enabled` TINYINT NOT NULL DEFAULT 1,
  `effective_from` VARCHAR(10) NULL,
  `effective_to` VARCHAR(10) NULL,
  `note` VARCHAR(255) NULL,
  `extra` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_4ce92c861e644bd791b7d32c7a` ON `platform_fee_templates` (`platform_id`);

-- permissions
CREATE TABLE `permissions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `parent_id` BIGINT UNSIGNED NULL,
  `name` VARCHAR(64) NOT NULL,
  `code` VARCHAR(64) NOT NULL,
  `type` VARCHAR(16) NOT NULL DEFAULT 'api',
  `route` VARCHAR(128) NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- operation_logs
CREATE TABLE `operation_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NULL,
  `action` VARCHAR(64) NOT NULL,
  `module` VARCHAR(64) NOT NULL,
  `detail` TEXT NULL,
  `ip` VARCHAR(64) NULL,
  `user_agent` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_4b5947763b1f5e3e33942ab5b7` ON `operation_logs` (`created_at`);
CREATE INDEX `IDX_93b1fa735c5aba891f1e917a33` ON `operation_logs` (`user_id`);

-- no_ad_confirmations
CREATE TABLE `no_ad_confirmations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `confirmed_by` BIGINT UNSIGNED NULL,
  `note` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_a92cdfc57798b7d9eec293fb7d` ON `no_ad_confirmations` (`month`);

-- month_status
CREATE TABLE `month_status` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month` VARCHAR(7) NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'uploading',
  `snapshot` TEXT NULL,
  `closed_by` BIGINT UNSIGNED NULL,
  `closed_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- logistics_intercept_allocations
CREATE TABLE `logistics_intercept_allocations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `bill_id` BIGINT UNSIGNED NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_aea85d14f82f46a64e2a423744` ON `logistics_intercept_allocations` (`bill_id`, `platform_id`);

-- logistics_bills
CREATE TABLE `logistics_bills` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `batch_id` BIGINT UNSIGNED NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `total_orders` INT NOT NULL DEFAULT 0,
  `express_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `order_no_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `express_payable` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `operation_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `intercept_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `actual_payable` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `unit_fee` DECIMAL(18,4) NOT NULL DEFAULT 0,
  `allocated_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `diff` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `status` VARCHAR(16) NOT NULL DEFAULT 'pending',
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_f4a695656b14d13c6f5ef5b575` ON `logistics_bills` (`month`);
CREATE INDEX `IDX_bbdfba9dafb880b085e98c259b` ON `logistics_bills` (`batch_id`);

-- login_logs
CREATE TABLE `login_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NULL,
  `username` VARCHAR(64) NOT NULL,
  `ip` VARCHAR(64) NULL,
  `user_agent` VARCHAR(255) NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'success',
  `message` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_078394cac46d63df7607eb2f8a` ON `login_logs` (`created_at`);
CREATE INDEX `IDX_e2dffa109d0d3dbd94a0a51669` ON `login_logs` (`user_id`);

-- jst_order_lines
CREATE TABLE `jst_order_lines` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `batch_id` BIGINT UNSIGNED NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `internal_order_no` VARCHAR(64) NULL,
  `online_order_no` VARCHAR(64) NULL,
  `sub_order_no` VARCHAR(64) NULL,
  `original_online_order_no` VARCHAR(64) NULL,
  `order_time` VARCHAR(32) NULL,
  `ship_date` VARCHAR(32) NULL,
  `platform_site` VARCHAR(32) NULL,
  `order_source` VARCHAR(32) NULL,
  `sku` VARCHAR(64) NULL,
  `product_name` VARCHAR(255) NULL,
  `quantity` INT NOT NULL DEFAULT 0,
  `unit_price` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `product_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `is_gift` VARCHAR(16) NULL,
  `buyer_paid` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `seller_received` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `order_paid_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `refund_quantity` INT NOT NULL DEFAULT 0,
  `order_refund_amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `order_status` VARCHAR(32) NULL,
  `sub_order_status` VARCHAR(32) NULL,
  `refund_status` VARCHAR(32) NULL,
  `anomaly` TINYINT NOT NULL DEFAULT 0,
  `unique_key` VARCHAR(32) NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_581000714e93645de10e480bbe` ON `jst_order_lines` (`sku`);
CREATE INDEX `IDX_32f81c6bd99aef665908f969d2` ON `jst_order_lines` (`online_order_no`);
CREATE INDEX `IDX_b7a0e3fef5adf6f99fcbf4368b` ON `jst_order_lines` (`platform_id`, `ship_date`);

-- finance_categories
CREATE TABLE `finance_categories` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NULL,
  `parent_id` BIGINT UNSIGNED NULL,
  `name` VARCHAR(64) NOT NULL,
  `level` INT NOT NULL DEFAULT 1,
  `type` VARCHAR(16) NOT NULL DEFAULT 'expense',
  `rollup` VARCHAR(32) NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- expense_rules
CREATE TABLE `expense_rules` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category` VARCHAR(32) NOT NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `keyword` VARCHAR(64) NOT NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- expense_data
CREATE TABLE `expense_data` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `upload_id` BIGINT UNSIGNED NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `month` VARCHAR(7) NOT NULL,
  `week` VARCHAR(16) NULL,
  `total_expense` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `ad_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `logistics_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `other_cost` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `withdrawal` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_3186a1a258ba9f06614c18daa2` ON `expense_data` (`platform_id`, `month`);

-- erp_orders
CREATE TABLE `erp_orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `batch_id` BIGINT UNSIGNED NULL,
  `platform_id` BIGINT UNSIGNED NULL,
  `platform_order_no` VARCHAR(64) NULL,
  `erp_order_no` VARCHAR(64) NULL,
  `logistics_no` VARCHAR(64) NULL,
  `order_time` VARCHAR(32) NULL,
  `ship_month` VARCHAR(7) NULL,
  `raw_sku` VARCHAR(64) NULL,
  `base_sku` VARCHAR(64) NULL,
  `bundle_multiplier` INT NOT NULL DEFAULT 1,
  `product_name` VARCHAR(128) NULL,
  `base_quantity` INT NOT NULL DEFAULT 0,
  `express_weight` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `express_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `operation_fee` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `match_status` VARCHAR(16) NOT NULL DEFAULT 'pending',
  `pending` TINYINT NOT NULL DEFAULT 0,
  `source_row_no` INT NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_eb6b2055e29cb6f91e3fad6536` ON `erp_orders` (`platform_order_no`);
CREATE INDEX `IDX_dbcb0a8e6e03ad9c782a4b438d` ON `erp_orders` (`platform_id`, `ship_month`);

-- employees
CREATE TABLE `employees` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(64) NOT NULL,
  `employee_no` VARCHAR(32) NULL,
  `scope_type` VARCHAR(16) NULL,
  `status` TINYINT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- employee_platforms
CREATE TABLE `employee_platforms` (
  `employee_id` BIGINT UNSIGNED NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`employee_id`, `platform_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- douyin_insurance_lines
CREATE TABLE `douyin_insurance_lines` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `batch_id` BIGINT UNSIGNED NULL,
  `insurance_no` VARCHAR(64) NULL,
  `flow_no` VARCHAR(64) NULL,
  `sub_order_no` VARCHAR(64) NULL,
  `description` VARCHAR(64) NULL,
  `occur_time` VARCHAR(32) NULL,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_eb0ac6d9e01a4403e527335a17` ON `douyin_insurance_lines` (`flow_no`);

-- data_status
CREATE TABLE `data_status` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `has_sales` TINYINT NOT NULL DEFAULT 0,
  `has_ad` TINYINT NOT NULL DEFAULT 0,
  `has_logistics` TINYINT NOT NULL DEFAULT 0,
  `has_other` TINYINT NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- category_mapping_rules
CREATE TABLE `category_mapping_rules` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NULL,
  `file_type` VARCHAR(32) NULL,
  `sheet_type` VARCHAR(64) NULL,
  `raw_type` VARCHAR(64) NULL,
  `keyword_pattern` VARCHAR(255) NULL,
  `direction` VARCHAR(16) NULL,
  `category_code` VARCHAR(64) NOT NULL,
  `priority` INT NOT NULL DEFAULT 100,
  `effective_from` VARCHAR(10) NULL,
  `effective_to` VARCHAR(10) NULL,
  `version` INT NOT NULL DEFAULT 1,
  `enabled` TINYINT NOT NULL DEFAULT 1,
  `created_by` BIGINT UNSIGNED NULL,
  `updated_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_9dde95d381e7c4ca347e53fcf1` ON `category_mapping_rules` (`platform_id`, `file_type`, `priority`);

-- base_costs
CREATE TABLE `base_costs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `name` VARCHAR(128) NOT NULL,
  `amount` DECIMAL(18,2) NOT NULL DEFAULT 0,
  `note` VARCHAR(255) NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_49001116dec35c869fff620650` ON `base_costs` (`platform_id`, `month`);

-- alert_records
CREATE TABLE `alert_records` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `week` VARCHAR(16) NULL,
  `metric` VARCHAR(16) NOT NULL,
  `value` DECIMAL(18,4) NOT NULL DEFAULT 0,
  `threshold` DECIMAL(18,4) NOT NULL DEFAULT 0,
  `level` VARCHAR(16) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_342f5cd524e111ed8ca2764888` ON `alert_records` (`platform_id`, `month`);

-- ad_spend_confirmations
CREATE TABLE `ad_spend_confirmations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month` VARCHAR(7) NOT NULL,
  `platform_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'confirmed',
  `confirmed_by` BIGINT UNSIGNED NULL,
  `confirmed_at` DATETIME NULL,
  `note` VARCHAR(255) NULL,
  `revoked_at` DATETIME NULL,
  `revoked_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  `updated_at` DATETIME NOT NULL DEFAULT 'CURRENT_TIMESTAMP(6)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX `IDX_3472d6f8ec819884bb4f86e029` ON `ad_spend_confirmations` (`month`, `platform_id`, `product_id`);

SET FOREIGN_KEY_CHECKS = 1;