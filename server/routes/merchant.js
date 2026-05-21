// ============================================
// 商家端API路由
// 所有接口前缀：/api/merchant
// ============================================
const express = require('express');
const router = express.Router();
const merchantController = require('../controllers/merchantController');
const { verifyMerchant, verifyMerchantStatus } = require('../middleware/auth');
const { singleImage } = require('../middleware/upload');

// ---------- 认证相关 ----------
// 微信授权登录
router.post('/login/wechat', merchantController.wechatLogin);
// 发送短信验证码
router.post('/send-code', merchantController.sendCode);

// ---------- 入驻申请 ----------
// 提交入驻申请
router.post('/register', singleImage, merchantController.register);

// ---------- 以下接口需要登录 ----------
// ---------- 店铺管理 ----------
// 获取店铺信息
router.get('/shop', verifyMerchant, verifyMerchantStatus, merchantController.getShopInfo);
// 更新店铺信息
router.put('/shop', verifyMerchant, verifyMerchantStatus, singleImage, merchantController.updateShopInfo);
// 获取店铺统计数据
router.get('/shop/stats', verifyMerchant, verifyMerchantStatus, merchantController.getShopStats);

// ---------- 商品分类管理 ----------
// 获取商品分类列表
router.get('/categories', verifyMerchant, verifyMerchantStatus, merchantController.getCategories);
// 添加商品分类
router.post('/category', verifyMerchant, verifyMerchantStatus, merchantController.addCategory);
// 更新商品分类
router.put('/category/:id', verifyMerchant, verifyMerchantStatus, merchantController.updateCategory);
// 删除商品分类
router.delete('/category/:id', verifyMerchant, verifyMerchantStatus, merchantController.deleteCategory);

// ---------- 商品管理 ----------
// 获取商品列表
router.get('/goods', verifyMerchant, verifyMerchantStatus, merchantController.getGoods);
// 获取单个商品
router.get('/goods/:id', verifyMerchant, verifyMerchantStatus, merchantController.getGoodsDetail);
// 添加商品
router.post('/goods', verifyMerchant, verifyMerchantStatus, singleImage, merchantController.addGoods);
// 更新商品
router.put('/goods/:id', verifyMerchant, verifyMerchantStatus, singleImage, merchantController.updateGoods);
// 删除商品
router.delete('/goods/:id', verifyMerchant, verifyMerchantStatus, merchantController.deleteGoods);
// 商品上下架
router.put('/goods/:id/status', verifyMerchant, verifyMerchantStatus, merchantController.updateGoodsStatus);

// ---------- 财务 ----------
// 获取收入流水
router.get('/finance/records', verifyMerchant, verifyMerchantStatus, merchantController.getFinanceRecords);
// 获取收入统计
router.get('/finance/stats', verifyMerchant, verifyMerchantStatus, merchantController.getFinanceStats);
// 提现申请
router.post('/withdraw', verifyMerchant, verifyMerchantStatus, merchantController.withdraw);
// 获取提现记录
router.get('/withdraw-records', verifyMerchant, verifyMerchantStatus, merchantController.getWithdrawRecords);

// ---------- 评价管理 ----------
// 获取评价列表
router.get('/evaluations', verifyMerchant, verifyMerchantStatus, merchantController.getEvaluations);
// 回复评价
router.post('/evaluation/reply', verifyMerchant, verifyMerchantStatus, merchantController.replyEvaluation);

module.exports = router;
