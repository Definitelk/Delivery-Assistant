// ============================================
// 优惠券页面
// ============================================
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    currentTab: 0,
    coupons: [],
    availableCoupons: [],
    loading: false
  },

  onShow() {
    if (!app.globalData.token) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }
    this.loadCoupons();
  },

  async loadCoupons() {
    this.setData({ loading: true });
    try {
      const [myCoupons, available] = await Promise.all([
        api.get('/api/user/coupons', { status: this.data.currentTab }, false),
        api.get('/api/user/coupons/available', {}, false)
      ]);
      this.setData({
        coupons: myCoupons.list || [],
        availableCoupons: available.list || []
      });
    } catch (err) {
      console.error('[加载优惠券失败]', err);
    } finally {
      this.setData({ loading: false });
    }
  },

  // 切换tab
  onTabTap(e) {
    const index = parseInt(e.currentTarget.dataset.index);
    this.setData({ currentTab: index });
    this.loadCoupons();
  },

  // 领取优惠券
  async receiveCoupon(e) {
    const templateId = e.currentTarget.dataset.id;
    try {
      await api.post('/api/user/coupon/receive', { templateId });
      wx.showToast({ title: '领取成功', icon: 'success' });
      this.loadCoupons();
    } catch (err) {
      console.error('[领取优惠券失败]', err);
    }
  }
});
