// ============================================
// 骑手订单大厅（抢单 + 我的订单）
// ============================================
const app = getApp();

Page({
  data: {
    currentTab: 0,         // 0抢单大厅 1我的订单
    pendingOrders: [],     // 待抢订单
    myOrders: [],          // 我的订单
    onlineStatus: 1,       // 在线状态
    loading: false,
    page: 1,
    hasMore: true
  },

  onShow() {
    if (!app.checkLogin()) return;
    this.loadData();
  },

  async loadData() {
    this.setData({ loading: true });
    try {
      // 获取位置并加载待配送订单
      wx.getLocation({
        type: 'gcj02',
        success: async (locationRes) => {
          const [pendingRes, myOrdersRes] = await Promise.all([
            this.request('/api/order/pending-delivery', { latitude: locationRes.latitude, longitude: locationRes.longitude }),
            this.request('/api/order/rider/list', { page: 1, pageSize: 20 })
          ]);
          if (pendingRes.code === 200) this.setData({ pendingOrders: pendingRes.data.list || [] });
          if (myOrdersRes.code === 200) this.setData({ myOrders: myOrdersRes.data.list || [] });
        },
        fail: async () => {
          const [pendingRes, myOrdersRes] = await Promise.all([
            this.request('/api/order/pending-delivery'),
            this.request('/api/order/rider/list', { page: 1, pageSize: 20 })
          ]);
          if (pendingRes.code === 200) this.setData({ pendingOrders: pendingRes.data.list || [] });
          if (myOrdersRes.code === 200) this.setData({ myOrders: myOrdersRes.data.list || [] });
        }
      });
    } catch (err) { console.error('[加载失败]', err); }
    finally { this.setData({ loading: false }); }
  },

  request(url, data, method = 'GET') {
    return new Promise((resolve, reject) => {
      wx.request({
        url: app.globalData.baseUrl + url, method, data,
        header: { 'Authorization': 'Bearer ' + app.globalData.token },
        success: (res) => resolve(res.data), fail: reject
      });
    });
  },

  onPullDownRefresh() { this.loadData().then(() => wx.stopPullDownRefresh()); },

  // 切换tab
  onTabTap(e) { this.setData({ currentTab: parseInt(e.currentTarget.dataset.index) }); },

  // 抢单
  async grabOrder(e) {
    const orderId = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认抢单', content: '确定要接这笔订单吗？',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          const r = await this.request('/api/order/grab', { orderId }, 'POST');
          if (r.code === 200) {
            wx.showToast({ title: '抢单成功', icon: 'success' });
            this.loadData();
          } else { wx.showToast({ title: r.message, icon: 'none' }); }
        } catch (err) { wx.showToast({ title: '抢单失败', icon: 'none' }); }
      }
    });
  },

  // 切换在线状态
  async toggleOnline() {
    const newStatus = this.data.onlineStatus ? 0 : 1;
    try {
      const r = await this.request('/api/rider/online-status', { onlineStatus: newStatus }, 'POST');
      if (r.code === 200) {
        this.setData({ onlineStatus: newStatus });
        wx.showToast({ title: newStatus ? '已上线' : '已离线', icon: 'success' });
      }
    } catch (err) { wx.showToast({ title: '操作失败', icon: 'none' }); }
  },

  goOrderDetail(e) { wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + e.currentTarget.dataset.id }); },
  goProfile() { wx.navigateTo({ url: '/pages/profile/profile' }); },
  goFinance() { wx.navigateTo({ url: '/pages/finance/finance' }); }
});
