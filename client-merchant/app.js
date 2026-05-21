// ============================================
// 商家端小程序 - 应用入口
// ============================================
App({
  globalData: {
    baseUrl: 'http://localhost:3000',  // 【你的服务器地址】
    token: '',
    merchantId: null,
    shopInfo: null
  },

  onLaunch() {
    const token = wx.getStorageSync('merchant_token');
    const shopInfo = wx.getStorageSync('shop_info');
    if (token) {
      this.globalData.token = token;
      this.globalData.shopInfo = shopInfo;
      if (shopInfo) this.globalData.merchantId = shopInfo.id;
    }
  },

  // 保存登录信息
  saveLogin(token, shopInfo) {
    this.globalData.token = token;
    this.globalData.shopInfo = shopInfo;
    this.globalData.merchantId = shopInfo ? shopInfo.id : null;
    wx.setStorageSync('merchant_token', token);
    wx.setStorageSync('shop_info', shopInfo);
  },

  // 退出登录
  logout() {
    this.globalData.token = '';
    this.globalData.shopInfo = null;
    this.globalData.merchantId = null;
    wx.removeStorageSync('merchant_token');
    wx.removeStorageSync('shop_info');
  },

  // 检查登录
  checkLogin() {
    if (!this.globalData.token) {
      wx.redirectTo({ url: '/pages/login/login' });
      return false;
    }
    return true;
  }
});
