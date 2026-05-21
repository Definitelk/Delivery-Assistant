-- ============================================
-- 外卖平台 数据库初始化脚本
-- 数据库：MySQL 8.0
-- 字符集：utf8mb4
-- ============================================

-- 创建数据库
CREATE DATABASE IF NOT EXISTS `takeout_platform` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE `takeout_platform`;

-- ============================================
-- 1. 用户表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_user` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '用户ID',
  `openid` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '微信OpenID',
  `unionid` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '微信UnionID',
  `nickname` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '用户昵称',
  `avatar` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '头像URL',
  `phone` VARCHAR(20) NOT NULL DEFAULT '' COMMENT '手机号',
  `gender` TINYINT NOT NULL DEFAULT 0 COMMENT '性别：0未知 1男 2女',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态：1正常 0禁用',
  `invite_code` VARCHAR(10) NOT NULL DEFAULT '' COMMENT '邀请码',
  `invite_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '邀请人ID',
  `balance` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '余额',
  `points` INT NOT NULL DEFAULT 0 COMMENT '积分',
  `last_login_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '最后登录时间',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_openid` (`openid`),
  KEY `idx_phone` (`phone`),
  KEY `idx_invite_code` (`invite_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- ============================================
-- 2. 用户地址表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_user_address` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '地址ID',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '用户ID',
  `contact_name` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '联系人姓名',
  `contact_phone` VARCHAR(20) NOT NULL DEFAULT '' COMMENT '联系人电话',
  `gender` TINYINT NOT NULL DEFAULT 1 COMMENT '性别：1先生 2女士',
  `province` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '省份',
  `city` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '城市',
  `district` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '区县',
  `address` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '详细地址',
  `house_number` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '门牌号',
  `latitude` DECIMAL(10,7) NOT NULL DEFAULT 0.0000000 COMMENT '纬度',
  `longitude` DECIMAL(10,7) NOT NULL DEFAULT 0.0000000 COMMENT '经度',
  `tag` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '标签：家、公司、学校',
  `is_default` TINYINT NOT NULL DEFAULT 0 COMMENT '是否默认地址：1是 0否',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户地址表';

-- ============================================
-- 3. 商家分类表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_merchant_category` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '分类ID',
  `name` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '分类名称',
  `icon` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '分类图标URL',
  `sort` INT NOT NULL DEFAULT 0 COMMENT '排序值，越小越靠前',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态：1启用 0禁用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商家分类表';

-- ============================================
-- 4. 商家表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_merchant` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '商家ID',
  `openid` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '商家微信OpenID',
  `phone` VARCHAR(20) NOT NULL DEFAULT '' COMMENT '手机号',
  `name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '店铺名称',
  `logo` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '店铺Logo URL',
  `cover` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '店铺封面图URL',
  `category_id` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商家分类ID',
  `description` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '店铺简介',
  `announcement` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '店铺公告',
  `business_license` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '营业执照图片URL',
  `food_license` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '食品经营许可证图片URL',
  `province` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '省份',
  `city` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '城市',
  `district` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '区县',
  `address` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '详细地址',
  `latitude` DECIMAL(10,7) NOT NULL DEFAULT 0.0000000 COMMENT '纬度',
  `longitude` DECIMAL(10,7) NOT NULL DEFAULT 0.0000000 COMMENT '经度',
  `business_hours_start` TIME NOT NULL DEFAULT '08:00:00' COMMENT '营业开始时间',
  `business_hours_end` TIME NOT NULL DEFAULT '22:00:00' COMMENT '营业结束时间',
  `delivery_radius` INT NOT NULL DEFAULT 3000 COMMENT '配送范围（米）',
  `delivery_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '配送费',
  `min_order_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '起送价',
  `packing_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '包装费',
  `monthly_sales` INT NOT NULL DEFAULT 0 COMMENT '月销量',
  `rating` DECIMAL(2,1) NOT NULL DEFAULT 5.0 COMMENT '评分',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '状态：0待审核 1已通过 2已拒绝 3已下线',
  `audit_remark` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '审核备注',
  `commission_rate` DECIMAL(5,2) NOT NULL DEFAULT 18.00 COMMENT '佣金比例(%)',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_category_id` (`category_id`),
  KEY `idx_status` (`status`),
  KEY `idx_city` (`city`),
  KEY `idx_rating` (`rating`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商家表';

-- ============================================
-- 5. 商品分类表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_goods_category` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '分类ID',
  `merchant_id` BIGINT UNSIGNED NOT NULL COMMENT '商家ID',
  `name` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '分类名称',
  `sort` INT NOT NULL DEFAULT 0 COMMENT '排序值',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_merchant_id` (`merchant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商品分类表';

-- ============================================
-- 6. 商品表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_goods` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '商品ID',
  `merchant_id` BIGINT UNSIGNED NOT NULL COMMENT '商家ID',
  `category_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商品分类ID',
  `name` VARCHAR(128) NOT NULL DEFAULT '' COMMENT '商品名称',
  `image` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '商品图片URL',
  `description` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '商品描述',
  `price` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '商品价格',
  `original_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '原价',
  `stock` INT NOT NULL DEFAULT 0 COMMENT '库存',
  `monthly_sales` INT NOT NULL DEFAULT 0 COMMENT '月销量',
  `specs` JSON COMMENT '规格信息JSON，如：[{"name":"大份","price":28.00},{"name":"小份","price":18.00}]',
  `is_recommend` TINYINT NOT NULL DEFAULT 0 COMMENT '是否推荐：1是 0否',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态：1上架 0下架',
  `sort` INT NOT NULL DEFAULT 0 COMMENT '排序值',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_merchant_id` (`merchant_id`),
  KEY `idx_category_id` (`category_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商品表';

-- ============================================
-- 7. 订单表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_order` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '订单ID',
  `order_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '订单号',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '用户ID',
  `merchant_id` BIGINT UNSIGNED NOT NULL COMMENT '商家ID',
  `rider_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '骑手ID',
  `user_address_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '用户地址ID',
  `address_snapshot` JSON COMMENT '地址快照JSON',
  `total_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '商品总金额',
  `delivery_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '配送费',
  `packing_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '包装费',
  `discount_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '优惠金额',
  `pay_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '实付金额',
  `coupon_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '使用的优惠券ID',
  `remark` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '订单备注',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '订单状态：1待支付 2已取消 3已支付(待接单) 4商家已接单 5配送中 6已完成 7退款中 8已退款 9商家拒单',
  `pay_status` TINYINT NOT NULL DEFAULT 0 COMMENT '支付状态：0未支付 1已支付 2已退款',
  `pay_type` VARCHAR(16) NOT NULL DEFAULT 'wechat' COMMENT '支付方式：wechat微信支付',
  `pay_time` DATETIME DEFAULT NULL COMMENT '支付时间',
  `transaction_id` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '微信支付交易号',
  `pickup_code` VARCHAR(8) NOT NULL DEFAULT '' COMMENT '取餐码',
  `cancel_reason` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '取消原因',
  `refund_reason` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '退款原因',
  `estimated_delivery_time` DATETIME DEFAULT NULL COMMENT '预计送达时间',
  `actual_delivery_time` DATETIME DEFAULT NULL COMMENT '实际送达时间',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_user_id` (`user_id`),
  KEY `idx_merchant_id` (`merchant_id`),
  KEY `idx_rider_id` (`rider_id`),
  KEY `idx_status` (`status`),
  KEY `idx_pay_status` (`pay_status`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单表';

-- ============================================
-- 8. 订单商品明细表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_order_item` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '明细ID',
  `order_id` BIGINT UNSIGNED NOT NULL COMMENT '订单ID',
  `goods_id` BIGINT UNSIGNED NOT NULL COMMENT '商品ID',
  `goods_name` VARCHAR(128) NOT NULL DEFAULT '' COMMENT '商品名称（快照）',
  `goods_image` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '商品图片（快照）',
  `spec_name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '规格名称',
  `price` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '单价',
  `quantity` INT NOT NULL DEFAULT 1 COMMENT '数量',
  `total_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '小计',
  PRIMARY KEY (`id`),
  KEY `idx_order_id` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单商品明细表';

-- ============================================
-- 9. 骑手表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_rider` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '骑手ID',
  `openid` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '微信OpenID',
  `phone` VARCHAR(20) NOT NULL DEFAULT '' COMMENT '手机号',
  `real_name` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '真实姓名',
  `id_card` VARCHAR(18) NOT NULL DEFAULT '' COMMENT '身份证号',
  `id_card_front` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '身份证正面照片URL',
  `id_card_back` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '身份证反面照片URL',
  `health_cert` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '健康证照片URL',
  `avatar` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '头像URL',
  `vehicle_type` VARCHAR(16) NOT NULL DEFAULT 'electric' COMMENT '车辆类型：electric电动车 motorcycle摩托车',
  `vehicle_plate` VARCHAR(16) NOT NULL DEFAULT '' COMMENT '车牌号',
  `balance` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '账户余额',
  `total_income` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '累计收入',
  `total_orders` INT NOT NULL DEFAULT 0 COMMENT '累计订单数',
  `rating` DECIMAL(2,1) NOT NULL DEFAULT 5.0 COMMENT '评分',
  `latitude` DECIMAL(10,7) NOT NULL DEFAULT 0.0000000 COMMENT '当前位置纬度',
  `longitude` DECIMAL(10,7) NOT NULL DEFAULT 0.0000000 COMMENT '当前位置经度',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '状态：0待审核 1已通过 2已拒绝 3已下线 4配送中',
  `online_status` TINYINT NOT NULL DEFAULT 0 COMMENT '在线状态：0离线 1在线 2忙碌',
  `audit_remark` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '审核备注',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_openid` (`openid`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='骑手表';

-- ============================================
-- 10. 优惠券模板表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_coupon_template` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '模板ID',
  `name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '优惠券名称',
  `type` TINYINT NOT NULL DEFAULT 1 COMMENT '类型：1满减券 2折扣券 3现金券',
  `condition_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '使用条件金额',
  `discount_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '优惠金额/折扣',
  `total_count` INT NOT NULL DEFAULT 0 COMMENT '发行总量',
  `received_count` INT NOT NULL DEFAULT 0 COMMENT '已领取数量',
  `per_user_limit` INT NOT NULL DEFAULT 1 COMMENT '每人限领数量',
  `valid_days` INT NOT NULL DEFAULT 7 COMMENT '有效天数（从领取日起）',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态：1启用 0禁用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='优惠券模板表';

-- ============================================
-- 11. 用户优惠券表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_user_coupon` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '用户ID',
  `template_id` BIGINT UNSIGNED NOT NULL COMMENT '优惠券模板ID',
  `name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '优惠券名称',
  `type` TINYINT NOT NULL DEFAULT 1 COMMENT '类型',
  `condition_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '使用条件',
  `discount_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '优惠金额',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '状态：0未使用 1已使用 2已过期',
  `used_at` DATETIME DEFAULT NULL COMMENT '使用时间',
  `used_order_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '使用的订单ID',
  `expire_time` DATETIME NOT NULL COMMENT '过期时间',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '领取时间',
  PRIMARY KEY (`id`),
  KEY `idx_user_id` (`user_id`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户优惠券表';

-- ============================================
-- 12. 活动表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_activity` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '活动ID',
  `merchant_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商家ID，0表示平台活动',
  `name` VARCHAR(128) NOT NULL DEFAULT '' COMMENT '活动名称',
  `type` TINYINT NOT NULL DEFAULT 1 COMMENT '类型：1满减 2首单立减 3折扣 4免配送费',
  `condition_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '条件金额',
  `discount_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '优惠金额',
  `start_time` DATETIME NOT NULL COMMENT '开始时间',
  `end_time` DATETIME NOT NULL COMMENT '结束时间',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态：1启用 0禁用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_merchant_id` (`merchant_id`),
  KEY `idx_time` (`start_time`, `end_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='活动表';

-- ============================================
-- 13. 首页轮播图表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_carousel` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '轮播图ID',
  `image` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '图片URL',
  `link_type` VARCHAR(16) NOT NULL DEFAULT '' COMMENT '链接类型：merchant商家 goods商品 url外部链接',
  `link_value` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '链接值',
  `sort` INT NOT NULL DEFAULT 0 COMMENT '排序值',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态：1启用 0禁用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='首页轮播图表';

-- ============================================
-- 14. 评价表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_evaluation` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '评价ID',
  `order_id` BIGINT UNSIGNED NOT NULL COMMENT '订单ID',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '用户ID',
  `merchant_id` BIGINT UNSIGNED NOT NULL COMMENT '商家ID',
  `rider_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '骑手ID',
  `goods_rating` DECIMAL(2,1) NOT NULL DEFAULT 5.0 COMMENT '商品评分',
  `delivery_rating` DECIMAL(2,1) NOT NULL DEFAULT 5.0 COMMENT '配送评分',
  `content` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '评价内容',
  `images` JSON COMMENT '评价图片JSON数组',
  `reply_content` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '商家回复内容',
  `reply_time` DATETIME DEFAULT NULL COMMENT '回复时间',
  `is_anonymous` TINYINT NOT NULL DEFAULT 0 COMMENT '是否匿名：1是 0否',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_order_id` (`order_id`),
  KEY `idx_merchant_id` (`merchant_id`),
  KEY `idx_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='评价表';

-- ============================================
-- 15. 提现记录表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_withdraw` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '提现ID',
  `user_type` VARCHAR(16) NOT NULL DEFAULT 'merchant' COMMENT '用户类型：merchant商家 rider骑手',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '用户ID（商家ID或骑手ID）',
  `amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '提现金额',
  `fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '手续费',
  `actual_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '实际到账金额',
  `account_type` VARCHAR(16) NOT NULL DEFAULT 'wechat' COMMENT '到账方式：wechat微信 alipay支付宝 bank银行卡',
  `account_info` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '到账账号信息',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '状态：0待审核 1已通过 2已拒绝 3已打款',
  `audit_remark` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '审核备注',
  `audit_time` DATETIME DEFAULT NULL COMMENT '审核时间',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '申请时间',
  PRIMARY KEY (`id`),
  KEY `idx_user` (`user_type`, `user_id`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='提现记录表';

-- ============================================
-- 16. 管理员表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_admin` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '管理员ID',
  `username` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '用户名',
  `password` VARCHAR(128) NOT NULL DEFAULT '' COMMENT '密码（bcrypt加密）',
  `nickname` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '昵称',
  `role` VARCHAR(16) NOT NULL DEFAULT 'admin' COMMENT '角色：super超级管理员 admin普通管理员',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态：1正常 0禁用',
  `last_login_time` DATETIME DEFAULT NULL COMMENT '最后登录时间',
  `last_login_ip` VARCHAR(45) NOT NULL DEFAULT '' COMMENT '最后登录IP',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='管理员表';

-- ============================================
-- 17. 系统配置表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_system_config` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '配置ID',
  `config_key` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '配置键',
  `config_value` TEXT COMMENT '配置值',
  `description` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '配置说明',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_config_key` (`config_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统配置表';

-- ============================================
-- 18. 订单操作日志表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_order_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '日志ID',
  `order_id` BIGINT UNSIGNED NOT NULL COMMENT '订单ID',
  `operator_type` VARCHAR(16) NOT NULL DEFAULT '' COMMENT '操作者类型：user用户 merchant商家 rider骑手 system系统',
  `operator_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作者ID',
  `action` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '操作动作',
  `description` VARCHAR(256) NOT NULL DEFAULT '' COMMENT '操作描述',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '操作时间',
  PRIMARY KEY (`id`),
  KEY `idx_order_id` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单操作日志表';

-- ============================================
-- 19. 用户登录验证码表
-- ============================================
CREATE TABLE IF NOT EXISTS `t_sms_code` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `phone` VARCHAR(20) NOT NULL DEFAULT '' COMMENT '手机号',
  `code` VARCHAR(10) NOT NULL DEFAULT '' COMMENT '验证码',
  `type` VARCHAR(16) NOT NULL DEFAULT 'login' COMMENT '类型：login登录 register注册 forget忘记密码',
  `expire_time` DATETIME NOT NULL COMMENT '过期时间',
  `is_used` TINYINT NOT NULL DEFAULT 0 COMMENT '是否已使用：1是 0否',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_phone` (`phone`),
  KEY `idx_expire_time` (`expire_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='短信验证码表';

-- ============================================
-- 初始数据
-- ============================================

-- 插入默认管理员（密码：admin123，bcrypt加密）
INSERT INTO `t_admin` (`username`, `password`, `nickname`, `role`) VALUES
('admin', '$2b$10$8K1p/a0dL1LXMIgoEDFrwOfMQkfAjkMBcGm/VyI6FqRCAMuzSfMS.', '超级管理员', 'super');

-- 插入商家分类初始数据
INSERT INTO `t_merchant_category` (`name`, `icon`, `sort`) VALUES
('中餐炒菜', '/images/category/chinese.png', 1),
('小吃快餐', '/images/category/fastfood.png', 2),
('奶茶饮品', '/images/category/drink.png', 3),
('烧烤夜宵', '/images/category/bbq.png', 4),
('特色火锅', '/images/category/hotpot.png', 5),
('日韩料理', '/images/category/japanese.png', 6),
('西餐蛋糕', '/images/category/western.png', 7),
('生鲜水果', '/images/category/fruit.png', 8),
('超市便利', '/images/category/market.png', 9),
('药品健康', '/images/category/medicine.png', 10);

-- 插入系统配置默认值
INSERT INTO `t_system_config` (`config_key`, `config_value`, `description`) VALUES
('platform_commission_rate', '18', '平台佣金比例(%)'),
('default_delivery_fee', '3.00', '默认配送费(元)'),
('min_withdraw_amount', '10.00', '最低提现金额(元)'),
('max_withdraw_amount', '50000.00', '最高提现金额(元)'),
('withdraw_fee_rate', '0.6', '提现手续费率(%)'),
('new_user_discount', '5.00', '新用户首单立减(元)'),
('auto_confirm_days', '3', '自动确认收货天数'),
('rider_delivery_commission', '4.00', '骑手配送佣金(元/单)'),
('service_phone', '400-000-0000', '客服电话'),
('app_name', '本地外卖', '平台名称'),
('about_us', '本地外卖是一家专注于本地生活服务的平台。', '关于我们');

-- ============================================
-- 数据库初始化完成
-- ============================================
