// ============================================
// 用户端API路由
// 所有接口前缀：/api/user
// ============================================
const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { verifyUser } = require('../middleware/auth');

// ---------- 认证相关 ----------
// 微信授权登录（通过code换取openid）
router.post('/login/wechat', userController.wechatLogin);
// 手机号验证码登录
router.post('/login/phone', userController.phoneLogin);
// 发送短信验证码
router.post('/send-code', userController.sendCode);
// 绑定手机号（微信登录后绑定）
router.post('/bind-phone', verifyUser, userController.bindPhone);

// ---------- 用户信息 ----------
// 获取用户信息
router.get('/profile', verifyUser, userController.getProfile);
// 更新用户信息（昵称、头像）
router.put('/profile', verifyUser, userController.updateProfile);

// ---------- 地址管理 ----------
// 获取地址列表
router.get('/addresses', verifyUser, userController.getAddresses);
// 获取单个地址详情
router.get('/address/:id', verifyUser, userController.getAddress);
// 添加地址
router.post('/address', verifyUser, userController.addAddress);
// 更新地址
router.put('/address/:id', verifyUser, userController.updateAddress);
// 删除地址
router.delete('/address/:id', verifyUser, userController.deleteAddress);
// 设置默认地址
router.put('/address/:id/default', verifyUser, userController.setDefaultAddress);

// ---------- 首页数据 ----------
// 获取首页数据（轮播图、分类、推荐商家）
router.get('/home', userController.getHomeData);
// 获取附近商家列表
router.get('/nearby-merchants', userController.getNearbyMerchants);
// 搜索商家和商品
router.get('/search', userController.search);

// ---------- 商家相关 ----------
// 获取商家详情
router.get('/merchant/:id', userController.getMerchantDetail);
// 获取商家商品列表（按分类）
router.get('/merchant/:id/goods', userController.getMerchantGoods);
// 获取商品详情
router.get('/goods/:id', userController.getGoodsDetail);

// ---------- 优惠券 ----------
// 获取可用优惠券列表
router.get('/coupons/available', verifyUser, userController.getAvailableCoupons);
// 获取我的优惠券
router.get('/coupons', verifyUser, userController.getMyCoupons);
// 领取优惠券
router.post('/coupon/receive', verifyUser, userController.receiveCoupon);

// ---------- 评价 ----------
// 提交评价
router.post('/evaluation', verifyUser, userController.submitEvaluation);
// 获取商家评价列表
router.get('/evaluations/merchant/:merchantId', userController.getMerchantEvaluations);

// ---------- 邀请 ----------
// 获取邀请信息
router.get('/invite', verifyUser, userController.getInviteInfo);

module.exports = router;
