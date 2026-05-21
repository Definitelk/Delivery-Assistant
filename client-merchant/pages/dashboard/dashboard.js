// ============================================
// 商家端首页/工作台
// ============================================
const app = getApp();

Page({
  data: {
    shopInfo: null,
    stats: { today: {}, month: {}, goodsCount: 0 },
    newOrders: [],
    audioCtx: null  // 新订单语音提醒
  },

  onShow() {
    if (!app.checkLogin()) return;
    this.loadData();
  },

  async loadData() {
    try {
      wx.showLoading({ title: '加载中...' });

      // 并行请求店铺信息和统计数据
      const [shopRes, statsRes] = await Promise.all([
        this.request('/api/merchant/shop'),
        this.request('/api/merchant/shop/stats')
      ]);

      if (shopRes.code === 200 && statsRes.code === 200) {
        this.setData({
          shopInfo: shopRes.data.shopInfo,
          stats: statsRes.data
        });
      }

      // 加载新订单
      const ordersRes = await this.request('/api/order/merchant/list', { status: 'new', pageSize: 5 });
      if (ordersRes.code === 200) {
        this.setData({ newOrders: ordersRes.data.list || [] });
      }

      wx.hideLoading();
    } catch (err) {
      wx.hideLoading();
      console.error('[加载数据失败]', err);
    }
  },

  // 封装请求方法
  request(url, data = {}, method = 'GET') {
    return new Promise((resolve, reject) => {
      wx.request({
        url: app.globalData.baseUrl + url,
        method, data,
        header: { 'Authorization': 'Bearer ' + app.globalData.token, 'Content-Type': 'application/json' },
        success: (res) => resolve(res.data),
        fail: reject
      });
    });
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.loadData().then(() => wx.stopPullDownRefresh());
  },

  // 各功能跳转
  goOrders(e) { const status = e && e.currentTarget.dataset.status; wx.navigateTo({ url: '/pages/orders/orders' + (status ? '?status=' + status : '') }); },
  goGoods() { wx.navigateTo({ url: '/pages/goods/goods' }); },
  goFinance() { wx.navigateTo({ url: '/pages/finance/finance' }); },
  goShopEdit() { wx.navigateTo({ url: '/pages/shop-edit/shop-edit' }); },
  goReviews() { wx.navigateTo({ url: '/pages/reviews/reviews' }); },
  goOrderDetail(e) { const id = e.currentTarget.dataset.id; wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + id }); },

  // 退出登录
  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出商家管理吗？',
      success: (res) => {
        if (res.confirm) {
          app.logout();
          wx.redirectTo({ url: '/pages/login/login' });
        }
      }
    });
  }
});
