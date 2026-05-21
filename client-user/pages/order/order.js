// ============================================
// 下单结算页
// ============================================
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    merchantId: null,
    items: [],               // 购物商品列表
    address: null,           // 选中的收货地址
    remark: '',              // 订单备注
    couponId: 0,             // 使用的优惠券ID
    coupon: null,            // 优惠券详情
    coupons: [],             // 可用优惠券列表
    totalAmount: 0,          // 商品总金额
    deliveryFee: 0,          // 配送费
    packingFee: 0,           // 包装费
    discountAmount: 0,       // 优惠金额
    payAmount: 0,            // 实付金额
    merchant: null,          // 商家信息
    submitting: false        // 是否正在提交
  },

  onLoad(options) {
    const merchantId = parseInt(options.merchantId);
    let items = [];
    try {
      items = JSON.parse(decodeURIComponent(options.items || '[]'));
    } catch (e) {
      items = [];
    }

    this.setData({ merchantId, items });
    this.loadOrderData();
  },

  onShow() {
    // 从地址选择页返回时刷新地址
    this.loadDefaultAddress();
  },

  // ============================================
  // 加载下单数据
  // ============================================
  async loadOrderData() {
    try {
      wx.showLoading({ title: '加载中...' });

      const merchantRes = await api.get('/api/user/merchant/' + this.data.merchantId);
      const merchant = merchantRes.merchant;

      // 计算金额
      let totalAmount = 0;
      this.data.items.forEach(item => {
        totalAmount += parseFloat(item.price || 0) * item.quantity;
      });

      const deliveryFee = parseFloat(merchant.delivery_fee) || 0;
      const packingFee = parseFloat(merchant.packing_fee) || 0;
      const payAmount = totalAmount + deliveryFee + packingFee;

      this.setData({
        merchant,
        totalAmount: totalAmount.toFixed(2),
        deliveryFee: deliveryFee.toFixed(2),
        packingFee: packingFee.toFixed(2),
        payAmount: payAmount.toFixed(2)
      });

      // 加载默认地址
      this.loadDefaultAddress();

      // 如果已登录，加载可用优惠券
      if (app.globalData.token) {
        this.loadCoupons();
      }

      wx.hideLoading();
    } catch (err) {
      wx.hideLoading();
      console.error('[加载下单数据失败]', err);
    }
  },

  // ============================================
  // 加载默认收货地址
  // ============================================
  async loadDefaultAddress() {
    if (!app.globalData.token) return;

    try {
      const data = await api.get('/api/user/addresses');
      const addresses = data.list || [];
      const defaultAddr = addresses.find(a => a.is_default) || addresses[0] || null;
      this.setData({ address: defaultAddr });
    } catch (err) {
      console.error('[加载地址失败]', err);
    }
  },

  // ============================================
  // 加载可用优惠券
  // ============================================
  async loadCoupons() {
    try {
      const data = await api.get('/api/user/coupons', { status: 0 });
      // 筛选满足使用条件的优惠券
      const coupons = (data.list || []).filter(c =>
        parseFloat(this.data.totalAmount) >= parseFloat(c.condition_amount)
      );
      this.setData({ coupons });
    } catch (err) {
      console.error('[加载优惠券失败]', err);
    }
  },

  // ============================================
  // 选择收货地址
  // ============================================
  goSelectAddress() {
    wx.navigateTo({ url: '/pages/address/address?mode=select' });
  },

  // ============================================
  // 选择优惠券
  // ============================================
  onSelectCoupon(e) {
    const index = e.detail.value;
    const coupon = this.data.coupons[index];
    if (coupon) {
      let discount = 0;
      if (coupon.type === 1 || coupon.type === 3) {
        discount = parseFloat(coupon.discount_amount);
      } else if (coupon.type === 2) {
        discount = parseFloat(this.data.totalAmount) * (1 - parseFloat(coupon.discount_amount) / 10);
      }
      discount = Math.min(discount, parseFloat(this.data.totalAmount));
      const payAmount = parseFloat(this.data.totalAmount) + parseFloat(this.data.deliveryFee) + parseFloat(this.data.packingFee) - discount;

      this.setData({
        couponId: coupon.id,
        coupon,
        discountAmount: discount.toFixed(2),
        payAmount: Math.max(0, payAmount).toFixed(2)
      });
    }
  },

  // ============================================
  // 输入备注
  // ============================================
  onRemarkInput(e) {
    this.setData({ remark: e.detail.value });
  },

  // ============================================
  // 提交订单
  // ============================================
  async submitOrder() {
    if (this.data.submitting) return;

    if (!this.data.address) {
      wx.showToast({ title: '请选择收货地址', icon: 'none' });
      return;
    }

    if (!app.globalData.token) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }

    this.setData({ submitting: true });
    wx.showLoading({ title: '提交订单中...', mask: true });

    try {
      const orderData = {
        merchantId: this.data.merchantId,
        addressId: this.data.address.id,
        items: this.data.items.map(item => ({
          goodsId: item.goodsId,
          quantity: item.quantity,
          specIndex: item.specIndex || 0
        })),
        remark: this.data.remark,
        couponId: this.data.couponId || 0
      };

      const data = await api.post('/api/order/create', orderData);

      wx.hideLoading();
      this.setData({ submitting: false });

      // 清空该商家购物车
      app.clearCart(this.data.merchantId);

      // 跳转到订单详情页
      wx.redirectTo({
        url: '/pages/order-detail/order-detail?id=' + data.order.id
      });

    } catch (err) {
      wx.hideLoading();
      this.setData({ submitting: false });
      console.error('[提交订单失败]', err);
    }
  }
});
