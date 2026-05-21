// ============================================
// 用户端首页逻辑
// ============================================
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    locationAddress: '正在定位...',  // 定位地址
    carousels: [],                   // 轮播图列表
    categories: [],                  // 商家分类
    merchants: [],                   // 商家列表
    currentSort: 'default',          // 当前排序方式
    newUserDiscount: 0,              // 新用户优惠金额
    isLogin: false,                  // 是否已登录
    loading: false,                  // 是否正在加载
    hasMore: true,                   // 是否还有更多数据
    page: 1                          // 当前页码
  },

  onLoad() {
    this.loadHomeData();
  },

  onShow() {
    // 每次显示页面时检查登录状态和位置
    this.setData({ isLogin: !!app.globalData.token });
    if (app.globalData.location && app.globalData.location.address) {
      this.setData({ locationAddress: app.globalData.location.address });
    }
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.setData({ page: 1, merchants: [], hasMore: true });
    this.loadHomeData().then(() => {
      wx.stopPullDownRefresh();
    });
  },

  // 上拉加载更多
  onReachBottom() {
    if (this.data.hasMore && !this.data.loading) {
      this.setData({ page: this.data.page + 1 });
      this.loadMerchants();
    }
  },

  // ============================================
  // 加载首页数据
  // ============================================
  async loadHomeData() {
    this.setData({ loading: true });

    try {
      const location = app.globalData.location;
      const params = {};
      if (location && location.latitude) {
        params.latitude = location.latitude;
        params.longitude = location.longitude;
      }

      const data = await api.get('/api/user/home', params, false);

      this.setData({
        carousels: data.carousels || [],
        categories: data.categories || [],
        merchants: data.merchants || [],
        newUserDiscount: data.newUserDiscount || 0
      });

    } catch (err) {
      console.error('[加载首页数据失败]', err);
    } finally {
      this.setData({ loading: false });
    }
  },

  // ============================================
  // 加载更多商家
  // ============================================
  async loadMerchants() {
    this.setData({ loading: true });

    try {
      const location = app.globalData.location;
      const params = {
        page: this.data.page,
        pageSize: 10,
        sortType: this.data.currentSort
      };
      if (location && location.latitude) {
        params.latitude = location.latitude;
        params.longitude = location.longitude;
      }

      const data = await api.get('/api/user/nearby-merchants', params, false);

      this.setData({
        merchants: [...this.data.merchants, ...(data.list || [])],
        hasMore: data.page < data.totalPages
      });

    } catch (err) {
      console.error('[加载商家列表失败]', err);
    } finally {
      this.setData({ loading: false });
    }
  },

  // ============================================
  // 选择收货地址
  // ============================================
  chooseLocation() {
    wx.navigateTo({ url: '/pages/address/address?mode=select' });
  },

  // ============================================
  // 跳转搜索页
  // ============================================
  goSearch() {
    wx.navigateTo({ url: '/pages/search/search' });
  },

  // ============================================
  // 跳转登录页
  // ============================================
  goLogin() {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  // ============================================
  // 点击分类筛选
  // ============================================
  onCategoryTap(e) {
    const categoryId = e.currentTarget.dataset.id;
    // 跳转到商家列表并带上分类ID
    // （简化为在当前页筛选，实际可通过参数传递给商家列表页）
    wx.showToast({ title: '筛选分类：' + categoryId, icon: 'none' });
  },

  // ============================================
  // 切换排序方式
  // ============================================
  onSortChange(e) {
    const sort = e.currentTarget.dataset.sort;
    if (sort === this.data.currentSort) return;
    this.setData({ currentSort: sort, page: 1, merchants: [], hasMore: true });
    this.loadMerchants();
  },

  // ============================================
  // 点击轮播图
  // ============================================
  onBannerTap(e) {
    const item = e.currentTarget.dataset.item;
    if (item.link_type === 'merchant' && item.link_value) {
      wx.navigateTo({ url: '/pages/merchant/merchant?id=' + item.link_value });
    } else if (item.link_type === 'url' && item.link_value) {
      // WebView方式打开链接（需配置业务域名）
      wx.showToast({ title: '链接跳转', icon: 'none' });
    }
  },

  // ============================================
  // 进入商家页面
  // ============================================
  goMerchant(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/merchant/merchant?id=' + id });
  }
});
