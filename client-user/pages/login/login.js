// ============================================
// 登录页逻辑
// ============================================
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    loginType: 'wechat',  // 登录方式：wechat / phone
    phone: '',            // 手机号
    code: '',             // 验证码
    countdown: 0,         // 发送验证码倒计时（秒）
    codeTimer: null       // 倒计时定时器
  },

  // 页面卸载时清除定时器
  onUnload() {
    if (this.data.codeTimer) {
      clearInterval(this.data.codeTimer);
    }
  },

  // ============================================
  // 切换登录方式
  // ============================================
  switchLoginType(e) {
    const type = e.currentTarget.dataset.type;
    this.setData({ loginType: type, phone: '', code: '' });
  },

  // ============================================
  // 输入手机号
  // ============================================
  onPhoneInput(e) {
    this.setData({ phone: e.detail.value });
  },

  // ============================================
  // 输入验证码
  // ============================================
  onCodeInput(e) {
    this.setData({ code: e.detail.value });
  },

  // ============================================
  // 发送短信验证码
  // ============================================
  async sendCode() {
    const phone = this.data.phone;
    if (!phone || phone.length !== 11) {
      wx.showToast({ title: '请输入正确的手机号', icon: 'none' });
      return;
    }

    try {
      await api.post('/api/user/send-code', { phone, type: 'login' });
      wx.showToast({ title: '验证码已发送', icon: 'success' });
      // 开始60秒倒计时
      this.setData({ countdown: 60 });
      const timer = setInterval(() => {
        if (this.data.countdown <= 1) {
          clearInterval(timer);
          this.setData({ countdown: 0, codeTimer: null });
        } else {
          this.setData({ countdown: this.data.countdown - 1 });
        }
      }, 1000);
      this.setData({ codeTimer: timer });
    } catch (err) {
      console.error('[发送验证码失败]', err);
    }
  },

  // ============================================
  // 微信一键登录
  // 调用wx.login获取code，传给后端换取token
  // ============================================
  wechatLogin() {
    wx.showLoading({ title: '登录中...', mask: true });

    wx.login({
      success: async (loginRes) => {
        try {
          const code = loginRes.code;
          // 获取用户信息（昵称和头像需要用户授权）
          const userProfile = await this.getUserProfile();

          const data = await api.post('/api/user/login/wechat', {
            code: code,
            nickname: userProfile.nickname || '',
            avatar: userProfile.avatar || ''
          }, false);

          this.loginSuccess(data);
        } catch (err) {
          wx.hideLoading();
          console.error('[微信登录失败]', err);
        }
      },
      fail: () => {
        wx.hideLoading();
        wx.showToast({ title: '微信登录失败，请重试', icon: 'none' });
      }
    });
  },

  // ============================================
  // 获取微信用户信息（昵称和头像）
  // ============================================
  getUserProfile() {
    return new Promise((resolve) => {
      // 新版微信小程序使用头像昵称填写能力
      // 此处简化处理，用户进入后可在个人中心设置
      resolve({ nickname: '', avatar: '' });
    });
  },

  // ============================================
  // 手机号验证码登录
  // ============================================
  async phoneLogin() {
    const { phone, code } = this.data;

    if (!phone || phone.length !== 11) {
      wx.showToast({ title: '请输入正确的手机号', icon: 'none' });
      return;
    }
    if (!code || code.length !== 6) {
      wx.showToast({ title: '请输入6位验证码', icon: 'none' });
      return;
    }

    try {
      const data = await api.post('/api/user/login/phone', { phone, code });
      this.loginSuccess(data);
    } catch (err) {
      console.error('[手机号登录失败]', err);
    }
  },

  // ============================================
  // 登录成功后保存token和用户信息
  // ============================================
  loginSuccess(data) {
    wx.hideLoading();

    // 保存token和用户信息
    app.globalData.token = data.token;
    app.globalData.userInfo = data.userInfo;

    try {
      wx.setStorageSync('token', data.token);
      wx.setStorageSync('userInfo', data.userInfo);
    } catch (e) {
      console.error('[保存登录信息失败]', e);
    }

    wx.showToast({ title: '登录成功', icon: 'success' });
    setTimeout(() => {
      wx.navigateBack();
    }, 1000);
  }
});
