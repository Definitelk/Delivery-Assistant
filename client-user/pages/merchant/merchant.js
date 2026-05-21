// ============================================
// 商家详情页 + 购物车
// ============================================
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    merchantId: null,
    merchant: null,           // 商家信息
    categoryGoods: [],        // 分类商品数据
    activeCategory: 0,        // 当前选中的分类
    cart: {},                 // 购物车
    cartList: [],             // 购物车列表
    cartTotalCount: 0,        // 购物车总数量
    cartTotalAmount: 0,       // 购物车总金额
    showCartPopup: false,     // 是否显示购物车弹窗
    loading: true
  },

  onLoad(options) {
    if (options.id) {
      this.setData({ merchantId: parseInt(options.id) });
      this.loadMerchantData();
    }
  },

  onShow() {
    this.updateCartData();
  },

  // ============================================
  // 加载商家数据
  // ============================================
  async loadMerchantData() {
    try {
      const id = this.data.merchantId;
      const [merchantRes, goodsRes] = await Promise.all([
        api.get('/api/user/merchant/' + id),
        api.get('/api/user/merchant/' + id + '/goods')
      ]);

      const merchant = merchantRes.merchant;
      const categoryGoods = goodsRes.categoryGoods || [];
      const activeCategory = categoryGoods.length > 0 ? categoryGoods[0].categoryId : 0;

      this.setData({
        merchant,
        categoryGoods,
        activeCategory,
        loading: false
      });

      this.updateCartData();
    } catch (err) {
      console.error('[加载商家数据失败]', err);
      this.setData({ loading: false });
    }
  },

  // ============================================
  // 切换商品分类
  // ============================================
  onCategoryTap(e) {
    this.setData({ activeCategory: e.currentTarget.dataset.id });
  },

  // ============================================
  // 添加商品到购物车
  // ============================================
  onAddToCart(e) {
    const goods = e.currentTarget.dataset.goods;
    const specIndex = e.currentTarget.dataset.specIndex || 0;

    app.addToCart(this.data.merchantId, goods, specIndex, 1);
    this.updateCartData();

    // 简单震动反馈
    wx.vibrateShort({ type: 'light' });
  },

  // ============================================
  // 减少商品数量
  // ============================================
  onReduceCart(e) {
    const goods = e.currentTarget.dataset.goods;
    const specIndex = e.currentTarget.dataset.specIndex || 0;
    const key = goods.id + '_' + specIndex;
    const cartItem = (app.globalData.cart[this.data.merchantId] || {})[key];

    if (cartItem) {
      app.updateCartQuantity(this.data.merchantId, key, cartItem.quantity - 1);
      this.updateCartData();
    }
  },

  // ============================================
  // 更新购物车数据显示
  // ============================================
  updateCartData() {
    const cart = app.globalData.cart[this.data.merchantId] || {};
    const cartList = Object.entries(cart).map(([key, item]) => ({
      key,
      ...item
    }));
    const { totalCount, totalAmount } = app.getCartTotal(this.data.merchantId);

    this.setData({
      cart,
      cartList,
      cartTotalCount: totalCount,
      cartTotalAmount: totalAmount.toFixed(2)
    });
  },

  // ============================================
  // 显示/隐藏购物车弹窗
  // ============================================
  toggleCartPopup() {
    if (this.data.cartTotalCount === 0) return;
    this.setData({ showCartPopup: !this.data.showCartPopup });
  },

  // ============================================
  // 去结算
  // ============================================
  goCheckout() {
    // 需要登录才能下单
    if (!app.globalData.token) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }

    if (this.data.cartTotalCount === 0) {
      wx.showToast({ title: '购物车为空', icon: 'none' });
      return;
    }

    this.setData({ showCartPopup: false });

    // 将购物车数据转为下单参数，通过页面参数传递
    const items = this.data.cartList.map(item => ({
      goodsId: item.goodsId,
      quantity: item.quantity,
      specIndex: item.specIndex
    }));

    wx.navigateTo({
      url: '/pages/order/order?merchantId=' + this.data.merchantId + '&items=' + encodeURIComponent(JSON.stringify(items))
    });
  }
});
