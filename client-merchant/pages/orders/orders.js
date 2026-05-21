// ============================================
// 商家订单管理页
// ============================================
const app = getApp();

Page({
  data: {
    tabs: [
      { key: 'new', label: '新订单' },
      { key: 'processing', label: '进行中' },
      { key: 'completed', label: '已完成' }
    ],
    currentTab: 0,
    orders: [],
    loading: false,
    page: 1,
    hasMore: true
  },

  onLoad(options) {
    if (options.status === 'new') this.setData({ currentTab: 0 });
  },

  onShow() {
    if (!app.checkLogin()) return;
    this.setData({ orders: [], page: 1, hasMore: true });
    this.loadOrders();
  },

  // 切换tab
  onTabTap(e) {
    const index = e.currentTarget.dataset.index;
    if (index === this.data.currentTab) return;
    this.setData({ currentTab: index, orders: [], page: 1, hasMore: true });
    this.loadOrders();
  },

  // 加载订单
  async loadOrders() {
    this.setData({ loading: true });
    try {
      const tab = this.data.tabs[this.data.currentTab];
      const res = await this.request('/api/order/merchant/list', { status: tab.key, page: this.data.page, pageSize: 10 });
      if (res.code === 200) {
        const { list, totalPages } = res.data;
        this.setData({
          orders: this.data.page === 1 ? list : [...this.data.orders, ...list],
          hasMore: this.data.page < totalPages
        });
      }
    } catch (err) { console.error('[加载订单失败]', err); }
    finally { this.setData({ loading: false }); }
  },

  request(url, data) {
    return new Promise((resolve, reject) => {
      wx.request({
        url: app.globalData.baseUrl + url, method: 'GET', data,
        header: { 'Authorization': 'Bearer ' + app.globalData.token },
        success: (res) => resolve(res.data), fail: reject
      });
    });
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.setData({ orders: [], page: 1, hasMore: true });
    this.loadOrders().then(() => wx.stopPullDownRefresh());
  },

  // 上拉加载更多
  onReachBottom() {
    if (this.data.hasMore && !this.data.loading) {
      this.setData({ page: this.data.page + 1 });
      this.loadOrders();
    }
  },

  // 接单
  async acceptOrder(e) {
    const orderId = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认接单', content: '确定要接受这笔订单吗？',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          const r = await this.request('/api/order/accept', { orderId }, 'POST');
          if (r.code === 200) {
            wx.showToast({ title: '接单成功', icon: 'success' });
            this.setData({ orders: [], page: 1, hasMore: true });
            this.loadOrders();
          } else { wx.showToast({ title: r.message, icon: 'none' }); }
        } catch (err) { wx.showToast({ title: '操作失败', icon: 'none' }); }
      }
    });
  },

  // 拒单
  async rejectOrder(e) {
    const orderId = e.currentTarget.dataset.id;
    wx.showModal({
      title: '拒单', editable: true, placeholderText: '请输入拒单原因',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          const r = await this.request('/api/order/reject', { orderId, reason: res.content || '商家拒单' }, 'POST');
          if (r.code === 200) {
            wx.showToast({ title: '已拒单', icon: 'success' });
            this.setData({ orders: [], page: 1, hasMore: true });
            this.loadOrders();
          } else { wx.showToast({ title: r.message, icon: 'none' }); }
        } catch (err) { wx.showToast({ title: '操作失败', icon: 'none' }); }
      }
    });
  },

  // 确认出餐
  async readyOrder(e) {
    const orderId = e.currentTarget.dataset.id;
    try {
      const r = await this.request('/api/order/ready', { orderId }, 'POST');
      if (r.code === 200) {
        wx.showToast({ title: '已确认出餐', icon: 'success' });
        this.loadOrders();
      } else { wx.showToast({ title: r.message, icon: 'none' }); }
    } catch (err) { wx.showToast({ title: '操作失败', icon: 'none' }); }
  },

  goOrderDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + id });
  }
});
