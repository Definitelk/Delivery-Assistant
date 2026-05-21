// ============================================
// 骑手端API路由
// 所有接口前缀：/api/rider
// ============================================
const express = require('express');
const router = express.Router();
const riderController = require('../controllers/riderController');
const { verifyRider, verifyRiderStatus } = require('../middleware/auth');
const { singleImage } = require('../middleware/upload');

// ---------- 认证相关 ----------
// 微信授权登录
router.post('/login/wechat', riderController.wechatLogin);
// 发送短信验证码
router.post('/send-code', riderController.sendCode);

// ---------- 注册申请 ----------
// 提交骑手注册申请
router.post('/register', singleImage, riderController.register);

// ---------- 以下接口需要登录 ----------
// ---------- 个人中心 ----------
// 获取骑手信息
router.get('/profile', verifyRider, riderController.getProfile);
// 更新骑手信息
router.put('/profile', verifyRider, riderController.updateProfile);
// 更新位置
router.post('/location', verifyRider, riderController.updateLocation);
// 切换在线状态
router.post('/online-status', verifyRider, riderController.toggleOnlineStatus);

// ---------- 财务 ----------
// 获取收入统计
router.get('/finance/stats', verifyRider, riderController.getFinanceStats);
// 获取收入流水
router.get('/finance/records', verifyRider, riderController.getFinanceRecords);
// 提现申请
router.post('/withdraw', verifyRider, riderController.withdraw);
// 获取提现记录
router.get('/withdraw-records', verifyRider, riderController.getWithdrawRecords);

// ---------- 统计 ----------
// 获取接单统计数据
router.get('/stats', verifyRider, riderController.getStats);

module.exports = router;
