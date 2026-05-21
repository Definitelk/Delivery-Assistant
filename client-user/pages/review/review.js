// ============================================
// 订单评价页
// ============================================
const api = require('../../utils/api');

Page({
  data: {
    orderId: null,
    goodsRating: 5,
    deliveryRating: 5,
    content: '',
    images: [],
    isAnonymous: false
  },

  onLoad(options) {
    if (options.orderId) {
      this.setData({ orderId: options.orderId });
    }
  },

  // 设置评分
  setRating(e) {
    const { type, value } = e.currentTarget.dataset;
    this.setData({ [type]: parseInt(value) });
  },

  // 输入评价内容
  onContentInput(e) {
    this.setData({ content: e.detail.value });
  },

  // 选择图片
  chooseImage() {
    wx.chooseImage({
      count: 9 - this.data.images.length,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        this.setData({ images: [...this.data.images, ...res.tempFilePaths] });
      }
    });
  },

  // 删除图片
  deleteImage(e) {
    const index = e.currentTarget.dataset.index;
    const images = this.data.images;
    images.splice(index, 1);
    this.setData({ images });
  },

  // 切换匿名
  toggleAnonymous() {
    this.setData({ isAnonymous: !this.data.isAnonymous });
  },

  // 提交评价
  async submitReview() {
    if (!this.data.content) {
      wx.showToast({ title: '请输入评价内容', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '提交中...' });

    try {
      // 先上传图片
      let imageUrls = [];
      for (const path of this.data.images) {
        try {
          const url = await api.uploadFile(path);
          imageUrls.push(url);
        } catch (err) {
          console.error('[图片上传失败]', err);
        }
      }

      await api.post('/api/user/evaluation', {
        orderId: parseInt(this.data.orderId),
        goodsRating: this.data.goodsRating,
        deliveryRating: this.data.deliveryRating,
        content: this.data.content,
        images: imageUrls,
        isAnonymous: this.data.isAnonymous
      });

      wx.hideLoading();
      wx.showToast({ title: '评价成功', icon: 'success' });
      setTimeout(() => wx.navigateBack(), 1000);
    } catch (err) {
      wx.hideLoading();
      console.error('[提交评价失败]', err);
    }
  }
});
