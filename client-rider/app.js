// ============================================
// 骑手端小程序 - 应用入口
// ============================================
App({
  globalData: {
    baseUrl: 'http://localhost:3000',  // 【你的服务器地址】
    token: '',
    riderId: null,
    riderInfo: null,
    locationTimer: null  // 定时上传位置
  },

  onLaunch() {
    const token = wx.getStorageSync('rider_token');
    const riderInfo = wx.getStorageSync('rider_info');
    if (token) {
      this.globalData.token = token;
      this.globalData.riderInfo = riderInfo;
      if (riderInfo) this.globalData.riderId = riderInfo.id;
      this.startLocationReport();
    }
  },

  // 保存登录信息
  saveLogin(token, riderInfo) {
    this.globalData.token = token;
    this.globalData.riderInfo = riderInfo;
    this.globalData.riderId = riderInfo ? riderInfo.id : null;
    wx.setStorageSync('rider_token', token);
    wx.setStorageSync('rider_info', riderInfo);
    this.startLocationReport();
  },

  // 退出登录
  logout() {
    this.stopLocationReport();
    this.globalData.token = '';
    this.globalData.riderInfo = null;
    this.globalData.riderId = null;
    wx.removeStorageSync('rider_token');
    wx.removeStorageSync('rider_info');
  },

  // 检查登录
  checkLogin() {
    if (!this.globalData.token) {
      wx.redirectTo({ url: '/pages/login/login' });
      return false;
    }
    return true;
  },

  // 开始定时上报位置（每30秒）
  startLocationReport() {
    if (this.globalData.locationTimer) return;
    this.reportLocation();
    this.globalData.locationTimer = setInterval(() => {
      this.reportLocation();
    }, 30000);
  },

  // 停止上报
  stopLocationReport() {
    if (this.globalData.locationTimer) {
      clearInterval(this.globalData.locationTimer);
      this.globalData.locationTimer = null;
    }
  },

  // 上报当前位置
  reportLocation() {
    if (!this.globalData.token) return;
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        wx.request({
          url: this.globalData.baseUrl + '/api/rider/location',
          method: 'POST',
          data: { latitude: res.latitude, longitude: res.longitude },
          header: { 'Authorization': 'Bearer ' + this.globalData.token }
        });
      },
      fail: () => {}  // 定位失败静默处理
    });
  }
});
