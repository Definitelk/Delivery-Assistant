// ============================================
// 订单列表页（订单Tab页）
// ============================================
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    currentTab: 0,         // 当前选中tab：0全部 1待支付 2进行中 3已完成
    orders: [],
    loading: false,
    hasMore: true,
    page: 1,
    tabs: [
      { key: '', label: '全部' },
      { key: '1', label: '待支付' },
      { key: 'processing', label: '进行中' },
      { key: '6', label: '已完成' }
    ],
    statusMap: {
      1: '待支付', 2: '已取消', 3: '待接单', 4: '已接单',
      5: '配送中', 6: '已完成', 7: '退款中', 8: '已退款', 9: '已拒单'
    }
  },

  onShow() {
    // 每次显示时刷新列表
    this.setData({ orders: [], page: 1, hasMore: true });
    this.loadOrders();
  },

  // 切换tab
  onTabTap(e) {
    const index = e.currentTarget.dataset.index;
    if (index === this.data.currentTab) return;
    this.setData({
      currentTab: index,
      orders: [],
      page: 1,
      hasMore: true
    });
    this.loadOrders();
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

  // ============================================
  // 加载订单列表
  // ============================================
  async loadOrders() {
    if (!app.globalData.token) return;

    this.setData({ loading: true });

    try {
      const tab = this.data.tabs[this.data.currentTab];
      const params = { page: this.data.page, pageSize: 10 };

      if (tab.key === 'processing') {
        // 进行中：已支付、已接单、配送中
        // 后端可通过status参数传入，此处用多个请求简化处理
      } else if (tab.key) {
        params.status = tab.key;
      }

      const data = await api.get('/api/order/user/list', params, false);
      const orders = data.list || [];

      // 处理进行中的筛选（前端过滤）
      let filteredOrders = orders;
      if (tab.key === 'processing') {
        filteredOrders = orders.filter(o => [3, 4, 5].includes(o.status));
      }

      this.setData({
        orders: this.data.page === 1 ? filteredOrders : [...this.data.orders, ...filteredOrders],
        hasMore: data.page < data.totalPages
      });

    } catch (err) {
      console.error('[加载订单列表失败]', err);
    } finally {
      this.setData({ loading: false });
    }
  },

  // ============================================
  // 跳转订单详情
  // ============================================
  goOrderDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + id });
  },

  // ============================================
  // 去支付
  // ============================================
  goPay(e) {
    const order = e.currentTarget.dataset.order;
    wx.showModal({
      title: '模拟支付',
      content: '订单金额：¥' + order.pay_amount + '\n\n（开发阶段模拟微信支付）',
      success: (res) => {
        if (res.confirm) {
          // 模拟支付成功
          wx.showToast({ title: '支付成功', icon: 'success' });
          setTimeout(() => {
            this.setData({ orders: [], page: 1, hasMore: true });
            this.loadOrders();
          }, 1000);
        }
      }
    });
  },

  // ============================================
  // 取消订单
  // ============================================
  cancelOrder(e) {
    const orderId = e.currentTarget.dataset.id;
    wx.showModal({
      title: '取消订单',
      content: '确定要取消这个订单吗？',
      success: async (res) => {
        if (res.confirm) {
          try {
            await api.post('/api/order/cancel', { orderId, reason: '用户主动取消' });
            wx.showToast({ title: '订单已取消', icon: 'success' });
            this.setData({ orders: [], page: 1, hasMore: true });
            this.loadOrders();
          } catch (err) {
            console.error('[取消订单失败]', err);
          }
        }
      }
    });
  },

  // ============================================
  // 确认收货
  // ============================================
  confirmReceive(e) {
    const orderId = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认收货',
      content: '确认已收到商品？',
      success: async (res) => {
        if (res.confirm) {
          try {
            // 模拟确认收货（实际由骑手确认送达）
            wx.showToast({ title: '已确认收货', icon: 'success' });
            this.setData({ orders: [], page: 1, hasMore: true });
            this.loadOrders();
          } catch (err) {
            console.error('[确认收货失败]', err);
          }
        }
      }
    });
  },

  // ============================================
  // 去评价
  // ============================================
  goReview(e) {
    const orderId = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/review/review?orderId=' + orderId });
  }
});
