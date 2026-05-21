// ============================================
// 骑手端登录
// ============================================
const app = getApp();

Page({
  data: { loading: false },

  wechatLogin() {
    if (this.data.loading) return;
    this.setData({ loading: true });
    wx.showLoading({ title: '登录中...', mask: true });

    wx.login({
      success: (loginRes) => {
        wx.request({
          url: app.globalData.baseUrl + '/api/rider/login/wechat',
          method: 'POST',
          data: { code: loginRes.code },
          success: (res) => {
            wx.hideLoading();
            this.setData({ loading: false });
            if (res.data.code === 200) {
              const data = res.data.data;
              if (data.isRegistered) {
                if (data.status === 'pending') {
                  wx.showModal({ title: '审核中', content: '您的骑手申请正在审核中', showCancel: false });
                } else if (data.status === 'rejected') {
                  wx.showModal({ title: '审核未通过', content: data.auditRemark || '', showCancel: false });
                } else if (data.status === 'approved') {
                  app.saveLogin(data.token, data.riderInfo);
                  wx.redirectTo({ url: '/pages/orders/orders' });
                }
              } else {
                wx.redirectTo({ url: '/pages/register/register' });
              }
            } else {
              wx.showToast({ title: res.data.message, icon: 'none' });
            }
          },
          fail: () => {
            wx.hideLoading();
            this.setData({ loading: false });
            wx.showToast({ title: '网络错误', icon: 'none' });
          }
        });
      }
    });
  }
});
