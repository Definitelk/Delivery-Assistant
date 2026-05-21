// ============================================
// 管理后台API路由
// 前缀：/api/admin
// 用于Web后台管理系统
// ============================================
const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { verifyAdmin, verifySuperAdmin } = require('../middleware/auth');

// ---------- 登录 ----------
// 管理后台登录
router.post('/login', adminController.login);
// 获取当前管理员信息
router.get('/current', verifyAdmin, adminController.getCurrentAdmin);
// 修改密码
router.put('/password', verifyAdmin, adminController.changePassword);
// 退出登录
router.post('/logout', verifyAdmin, adminController.logout);

// ---------- 数据看板 ----------
// 获取平台数据概览
router.get('/dashboard', verifyAdmin, adminController.getDashboard);

// ---------- 用户管理 ----------
// 获取用户列表
router.get('/users', verifyAdmin, adminController.getUsers);
// 获取用户详情（含订单列表）
router.get('/users/:id', verifyAdmin, adminController.getUserDetail);
// 禁用/启用用户
router.put('/users/:id/status', verifyAdmin, adminController.updateUserStatus);

// ---------- 商家管理 ----------
// 获取商家列表
router.get('/merchants', verifyAdmin, adminController.getMerchants);
// 获取商家详情
router.get('/merchants/:id', verifyAdmin, adminController.getMerchantDetail);
// 审核商家
router.put('/merchants/:id/audit', verifyAdmin, adminController.auditMerchant);
// 设置商家佣金
router.put('/merchants/:id/commission', verifyAdmin, adminController.setMerchantCommission);
// 强制下线/上线商家
router.put('/merchants/:id/status', verifyAdmin, adminController.updateMerchantStatus);

// ---------- 骑手管理 ----------
// 获取骑手列表
router.get('/riders', verifyAdmin, adminController.getRiders);
// 获取骑手详情
router.get('/riders/:id', verifyAdmin, adminController.getRiderDetail);
// 审核骑手
router.put('/riders/:id/audit', verifyAdmin, adminController.auditRider);
// 管理骑手状态
router.put('/riders/:id/status', verifyAdmin, adminController.updateRiderStatus);

// ---------- 订单管理 ----------
// 获取所有订单列表
router.get('/orders', verifyAdmin, adminController.getOrders);
// 获取订单详情
router.get('/orders/:id', verifyAdmin, adminController.getOrderDetail);
// 处理异常订单（退款等）
router.post('/orders/:id/handle', verifyAdmin, adminController.handleOrder);

// ---------- 提现审核 ----------
// 获取提现申请列表
router.get('/withdraws', verifyAdmin, adminController.getWithdraws);
// 审核提现申请
router.put('/withdraws/:id', verifyAdmin, adminController.auditWithdraw);

// ---------- 营销管理 ----------
// 获取优惠券模板列表
router.get('/coupons', verifyAdmin, adminController.getCouponTemplates);
// 创建优惠券模板
router.post('/coupons', verifyAdmin, adminController.createCouponTemplate);
// 更新优惠券模板状态
router.put('/coupons/:id', verifyAdmin, adminController.updateCouponTemplate);

// 获取活动列表
router.get('/activities', verifyAdmin, adminController.getActivities);
// 创建活动
router.post('/activities', verifyAdmin, adminController.createActivity);
// 更新活动状态
router.put('/activities/:id', verifyAdmin, adminController.updateActivity);

// 获取轮播图列表
router.get('/carousels', verifyAdmin, adminController.getCarousels);
// 创建轮播图
router.post('/carousels', verifyAdmin, adminController.createCarousel);
// 更新轮播图
router.put('/carousels/:id', verifyAdmin, adminController.updateCarousel);
// 删除轮播图
router.delete('/carousels/:id', verifyAdmin, adminController.deleteCarousel);

// ---------- 系统设置 ----------
// 获取系统配置列表
router.get('/config', verifyAdmin, adminController.getSystemConfig);
// 更新系统配置
router.put('/config', verifyAdmin, adminController.updateSystemConfig);

// ---------- 管理员管理（仅超级管理员） ----------
// 获取管理员列表
router.get('/admins', verifyAdmin, verifySuperAdmin, adminController.getAdmins);
// 创建管理员
router.post('/admins', verifyAdmin, verifySuperAdmin, adminController.createAdmin);
// 更新管理员状态
router.put('/admins/:id/status', verifyAdmin, verifySuperAdmin, adminController.updateAdminStatus);

module.exports = router;
