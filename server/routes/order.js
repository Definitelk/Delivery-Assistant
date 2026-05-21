// ============================================
// 订单API路由
// 前缀：/api/order
// 用户、商家、骑手共用订单相关接口
// ============================================
const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const { verifyUser, verifyMerchant, verifyMerchantStatus, verifyRider, verifyRiderStatus } = require('../middleware/auth');

// ---------- 用户端订单操作 ----------
// 创建订单（用户下单）
router.post('/create', verifyUser, orderController.createOrder);
// 获取用户订单列表
router.get('/user/list', verifyUser, orderController.getUserOrders);
// 获取用户订单详情
router.get('/user/detail/:id', verifyUser, orderController.getUserOrderDetail);
// 取消订单（用户）
router.post('/cancel', verifyUser, orderController.cancelOrder);
// 申请退款
router.post('/refund', verifyUser, orderController.refundOrder);
// 删除订单（软删除，仅限已完成/已取消订单）
router.delete('/:id', verifyUser, orderController.deleteOrder);
// 获取订单物流追踪信息
router.get('/tracking/:id', verifyUser, orderController.getOrderTracking);

// ---------- 商家端订单操作 ----------
// 获取商家订单列表
router.get('/merchant/list', verifyMerchant, verifyMerchantStatus, orderController.getMerchantOrders);
// 获取商家订单详情
router.get('/merchant/detail/:id', verifyMerchant, orderController.getMerchantOrderDetail);
// 接单
router.post('/accept', verifyMerchant, verifyMerchantStatus, orderController.acceptOrder);
// 拒单
router.post('/reject', verifyMerchant, verifyMerchantStatus, orderController.rejectOrder);
// 确认出餐（通知骑手取餐）
router.post('/ready', verifyMerchant, verifyMerchantStatus, orderController.readyOrder);

// ---------- 骑手端订单操作 ----------
// 获取骑手订单列表
router.get('/rider/list', verifyRider, verifyRiderStatus, orderController.getRiderOrders);
// 获取骑手订单详情
router.get('/rider/detail/:id', verifyRider, orderController.getRiderOrderDetail);
// 骑手抢单
router.post('/grab', verifyRider, verifyRiderStatus, orderController.grabOrder);
// 取餐确认
router.post('/pickup', verifyRider, verifyRiderStatus, orderController.pickupOrder);
// 送达确认
router.post('/deliver', verifyRider, verifyRiderStatus, orderController.deliverOrder);
// 异常上报
router.post('/report-issue', verifyRider, verifyRiderStatus, orderController.reportIssue);

// ---------- 待派送订单（骑手大厅） ----------
router.get('/pending-delivery', verifyRider, orderController.getPendingDeliveryOrders);

module.exports = router;
