// ============================================
// 个人中心页
// ============================================
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    userInfo: null,
    isLogin: false,
    orderStats: { pendingPay: 0, processing: 0, pendingReview: 0 }
  },

  onShow() {
    this.updateUserInfo();
  },

  // ============================================
  // 更新用户信息
  // ============================================
  async updateUserInfo() {
    const token = app.globalData.token;
    if (!token) {
      this.setData({ isLogin: false, userInfo: null });
      return;
    }

    this.setData({ isLogin: true });

    try {
      const data = await api.get('/api/user/profile');
      this.setData({
        userInfo: data.userInfo,
        orderStats: data.userInfo.orderStats || {}
      });
    } catch (err) {
      console.error('[获取用户信息失败]', err);
    }
  },

  // ============================================
  // 跳转登录
  // ============================================
  goLogin() {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  // ============================================
  // 地址管理
  // ============================================
  goAddress() {
    wx.navigateTo({ url: '/pages/address/address' });
  },

  // ============================================
  // 我的优惠券
  // ============================================
  goCoupons() {
    wx.navigateTo({ url: '/pages/coupons/coupons' });
  },

  // ============================================
  // 跳转订单列表（指定状态）
  // ============================================
  goOrders(e) {
    const type = e.currentTarget.dataset.type;
    let url = '/pages/orders/orders';
    if (type === 'pendingPay') url += '?tab=1';
    else if (type === 'processing') url += '?tab=2';
    else if (type === 'completed') url += '?tab=3';
    wx.switchTab({ url: '/pages/orders/orders' });
  },

  // ============================================
  // 邀请好友
  // ============================================
  goInvite() {
    if (!app.globalData.token) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }
    wx.showModal({
      title: '邀请好友',
      content: '您的邀请码：' + (this.data.userInfo ? this.data.userInfo.inviteCode : ''),
      showCancel: false
    });
  },

  // ============================================
  // 关于我们
  // ============================================
  aboutUs() {
    wx.showModal({
      title: '本地外卖',
      content: '本地外卖是一家专注于本地生活服务的平台，为您提供优质、快捷的外卖配送服务。',
      showCancel: false
    });
  },

  // ============================================
  // 联系客服
  // ============================================
  contactService() {
    wx.makePhoneCall({ phoneNumber: '400-000-0000' });
  }
});
