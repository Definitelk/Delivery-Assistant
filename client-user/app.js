// ============================================
// 用户端小程序 - 应用入口
// 初始化全局数据、检查登录状态、获取定位
// ============================================
App({
  // ---------- 全局数据 ----------
  globalData: {
    // 【请修改为你的服务器地址】
    // 开发环境使用本地地址，生产环境使用域名
    baseUrl: 'http://localhost:3000',  // 【你的服务器地址，如：https://api.yourdomain.com】
    token: '',          // JWT登录凭证
    userInfo: null,     // 用户信息
    location: null,     // 当前位置 {latitude, longitude, address}
    cart: {},           // 购物车数据 {merchantId: {goodsId: {goodsInfo, quantity}}}
    merchantId: null    // 当前购物车所属商家ID
  },

  // ---------- 应用启动时执行 ----------
  onLaunch() {
    // 检查本地存储的登录状态
    this.checkLoginStatus();
    // 获取用户位置
    this.getUserLocation();
  },

  // ============================================
  // 检查登录状态
  // 从本地存储中恢复token和用户信息
  // ============================================
  checkLoginStatus() {
    try {
      const token = wx.getStorageSync('token');
      const userInfo = wx.getStorageSync('userInfo');
      if (token) {
        this.globalData.token = token;
        this.globalData.userInfo = userInfo;
      }
    } catch (e) {
      console.error('[恢复登录状态失败]', e);
    }
  },

  // ============================================
  // 获取用户位置
  // 使用微信内置定位API获取经纬度，再通过高德地图逆地理编码获取地址
  // ============================================
  getUserLocation() {
    wx.getLocation({
      type: 'gcj02',  // 国测局坐标，用于高德地图
      success: (res) => {
        this.globalData.location = {
          latitude: res.latitude,
          longitude: res.longitude
        };
        // 通过服务器端代理调用高德地图API获取地址信息
        this.reverseGeocode(res.latitude, res.longitude);
      },
      fail: () => {
        // 定位失败使用默认位置（北京市中心）
        console.warn('[定位失败，使用默认位置]');
        this.globalData.location = {
          latitude: 39.9042,
          longitude: 116.4074,
          address: '北京市'
        };
      }
    });
  },

  // ============================================
  // 逆地理编码：经纬度转为地址描述
  // ============================================
  reverseGeocode(latitude, longitude) {
    const that = this;
    wx.request({
      url: this.globalData.baseUrl + '/api/common/location/regeo',
      data: { latitude, longitude },
      success(res) {
        if (res.data.code === 200) {
          that.globalData.location.address = res.data.data.address;
          // 触发全局位置更新事件
          that.onLocationReady && that.onLocationReady(that.globalData.location);
        }
      }
    });
  },

  // ============================================
  // 检查是否已登录，未登录则跳转登录页
  // ============================================
  checkLogin(callback) {
    if (this.globalData.token) {
      callback && callback();
    } else {
      wx.navigateTo({ url: '/pages/login/login' });
    }
  },

  // ============================================
  // 购物车管理
  // ============================================
  // 添加商品到购物车
  addToCart(merchantId, goods, specIndex, quantity) {
    const cart = this.globalData.cart;

    // 如果切换了商家，清空购物车
    if (this.globalData.merchantId && this.globalData.merchantId !== merchantId) {
      wx.showModal({
        title: '提示',
        content: '更换商家将清空当前购物车，是否继续？',
        success: (res) => {
          if (res.confirm) {
            this.globalData.cart = {};
            this.globalData.merchantId = merchantId;
            this._addToCart(merchantId, goods, specIndex, quantity);
          }
        }
      });
      return;
    }

    this.globalData.merchantId = merchantId;
    this._addToCart(merchantId, goods, specIndex, quantity);
  },

  _addToCart(merchantId, goods, specIndex, quantity) {
    const cart = this.globalData.cart;
    if (!cart[merchantId]) {
      cart[merchantId] = {};
    }

    const key = goods.id + '_' + (specIndex || 0);

    if (cart[merchantId][key]) {
      cart[merchantId][key].quantity += quantity;
    } else {
      cart[merchantId][key] = {
        goodsId: goods.id,
        goodsName: goods.name,
        goodsImage: goods.image,
        price: goods.price,
        specIndex: specIndex || 0,
        specName: goods.specs && goods.specs[specIndex] ? goods.specs[specIndex].name : '',
        quantity: quantity,
        stock: goods.stock
      };
    }
  },

  // 获取购物车总数量和总金额
  getCartTotal(merchantId) {
    const cart = this.globalData.cart[merchantId] || {};
    let totalCount = 0;
    let totalAmount = 0;

    Object.values(cart).forEach(item => {
      totalCount += item.quantity;
      let price = parseFloat(item.price);
      // 如果有规格，使用规格价格
      // （此处简化处理，实际规格价格已在上层计算）
      totalAmount += price * item.quantity;
    });

    return { totalCount, totalAmount };
  },

  // 获取购物车列表
  getCartList(merchantId) {
    return Object.values(this.globalData.cart[merchantId] || {});
  },

  // 更新购物车商品数量
  updateCartQuantity(merchantId, key, quantity) {
    const cart = this.globalData.cart;
    if (!cart[merchantId] || !cart[merchantId][key]) return;
    if (quantity <= 0) {
      delete cart[merchantId][key];
    } else {
      cart[merchantId][key].quantity = quantity;
    }
  },

  // 清空商家购物车
  clearCart(merchantId) {
    delete this.globalData.cart[merchantId];
    if (this.globalData.merchantId === merchantId) {
      this.globalData.merchantId = null;
    }
  }
});
