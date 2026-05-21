// ============================================
// 地址管理页
// ============================================
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    addresses: [],
    mode: 'manage',  // manage=管理模式 select=选择模式
    selectedId: null
  },

  onLoad(options) {
    if (options.mode === 'select') {
      this.setData({ mode: 'select' });
    }
  },

  onShow() {
    this.loadAddresses();
  },

  async loadAddresses() {
    if (!app.globalData.token) return;
    try {
      const data = await api.get('/api/user/addresses');
      this.setData({ addresses: data.list || [] });
    } catch (err) {
      console.error('[加载地址失败]', err);
    }
  },

  // 选择地址（选择模式）
  onSelectAddress(e) {
    if (this.data.mode !== 'select') return;
    const address = e.currentTarget.dataset.address;
    // 将选中的地址信息存入全局数据或上一页
    const pages = getCurrentPages();
    const prevPage = pages[pages.length - 2];
    if (prevPage) {
      prevPage.setData({ address: address });
    }
    wx.navigateBack();
  },

  // 添加新地址
  goAdd() {
    wx.navigateTo({ url: '/pages/address-edit/address-edit' });
  },

  // 编辑地址
  goEdit(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/address-edit/address-edit?id=' + id });
  },

  // 删除地址
  deleteAddress(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这个地址吗？',
      success: async (res) => {
        if (res.confirm) {
          try {
            await api.del('/api/user/address/' + id);
            wx.showToast({ title: '已删除', icon: 'success' });
            this.loadAddresses();
          } catch (err) {
            console.error('[删除地址失败]', err);
          }
        }
      }
    });
  },

  // 设置默认地址
  async setDefault(e) {
    const id = e.currentTarget.dataset.id;
    try {
      await api.put('/api/user/address/' + id + '/default');
      wx.showToast({ title: '已设为默认', icon: 'success' });
      this.loadAddresses();
    } catch (err) {
      console.error('[设置默认地址失败]', err);
    }
  }
});
