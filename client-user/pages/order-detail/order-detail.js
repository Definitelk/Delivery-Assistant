// ============================================
// 订单详情页
// ============================================
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    orderId: null,
    order: null,
    items: [],
    logs: [],
    rider: null,
    statusText: '',
    statusMap: {
      1: '待支付', 2: '已取消', 3: '待接单', 4: '已接单',
      5: '配送中', 6: '已完成', 7: '退款中', 8: '已退款', 9: '已拒单'
    }
  },

  onLoad(options) {
    if (options.id) {
      this.setData({ orderId: options.id });
      this.loadOrderDetail();
    }
  },

  // ============================================
  // 加载订单详情
  // ============================================
  async loadOrderDetail() {
    try {
      wx.showLoading({ title: '加载中...' });
      const data = await api.get('/api/order/user/detail/' + this.data.orderId);
      this.setData({
        order: data.order,
        items: data.items,
        logs: data.logs,
        rider: data.rider,
        statusText: this.data.statusMap[data.order.status] || ''
      });
      wx.hideLoading();
    } catch (err) {
      wx.hideLoading();
      console.error('[加载订单详情失败]', err);
    }
  },

  // ============================================
  // 复制订单号
  // ============================================
  copyOrderNo() {
    wx.setClipboardData({
      data: this.data.order.order_no || '',
      success: () => wx.showToast({ title: '已复制订单号' })
    });
  },

  // ============================================
  // 查看配送追踪
  // ============================================
  viewTracking() {
    wx.navigateTo({ url: '/pages/tracking/tracking?id=' + this.data.orderId });
  },

  // ============================================
  // 拨打骑手电话
  // ============================================
  callRider() {
    const rider = this.data.rider;
    if (rider && rider.phone) {
      wx.makePhoneCall({ phoneNumber: rider.phone });
    }
  },

  // ============================================
  // 拨打商家电话
  // ============================================
  callMerchant() {
    const merchant = this.data.order;
    if (merchant && merchant.merchant_phone) {
      wx.makePhoneCall({ phoneNumber: merchant.merchant_phone });
    }
  },

  // ============================================
  // 取消订单
  // ============================================
  cancelOrder() {
    wx.showModal({
      title: '取消订单',
      content: '确定要取消这个订单吗？',
      success: async (res) => {
        if (res.confirm) {
          try {
            await api.post('/api/order/cancel', { orderId: this.data.orderId, reason: '用户主动取消' });
            wx.showToast({ title: '订单已取消', icon: 'success' });
            this.loadOrderDetail();
          } catch (err) {
            console.error('[取消订单失败]', err);
          }
        }
      }
    });
  },

  // ============================================
  // 模拟支付
  // ============================================
  goPay() {
    wx.showModal({
      title: '模拟支付',
      content: '订单金额：¥' + (this.data.order ? this.data.order.pay_amount : '0.00') + '\n\n（开发阶段模拟微信支付）',
      success: (res) => {
        if (res.confirm) {
          wx.showToast({ title: '支付成功', icon: 'success' });
          setTimeout(() => this.loadOrderDetail(), 1000);
        }
      }
    });
  },

  // ============================================
  // 申请退款
  // ============================================
  applyRefund() {
    wx.showModal({
      title: '申请退款',
      content: '确定要申请退款吗？',
      success: async (res) => {
        if (res.confirm) {
          try {
            await api.post('/api/order/refund', { orderId: this.data.orderId, reason: '用户申请退款' });
            wx.showToast({ title: '退款申请已提交', icon: 'success' });
            this.loadOrderDetail();
          } catch (err) {
            console.error('[申请退款失败]', err);
          }
        }
      }
    });
  },

  // ============================================
  // 去评价
  // ============================================
  goReview() {
    wx.navigateTo({ url: '/pages/review/review?orderId=' + this.data.orderId });
  }
});
