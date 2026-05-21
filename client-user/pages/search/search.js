// ============================================
// 搜索页
// ============================================
const api = require('../../utils/api');

Page({
  data: {
    keyword: '',
    merchants: [],
    goods: [],
    historyList: [],
    searched: false
  },

  onLoad() {
    // 加载搜索历史
    const history = wx.getStorageSync('searchHistory') || [];
    this.setData({ historyList: history });
  },

  // 输入搜索词
  onInput(e) {
    this.setData({ keyword: e.detail.value });
  },

  // 执行搜索
  async doSearch(e) {
    const keyword = this.data.keyword || (e && e.detail.value);
    if (!keyword.trim()) return;

    try {
      wx.showLoading({ title: '搜索中...' });
      const data = await api.get('/api/user/search', { keyword: keyword.trim() });
      this.setData({
        merchants: data.merchants || [],
        goods: data.goods || [],
        searched: true
      });
      wx.hideLoading();

      // 保存搜索历史
      let history = this.data.historyList.filter(h => h !== keyword.trim());
      history.unshift(keyword.trim());
      if (history.length > 20) history.pop();
      this.setData({ historyList: history });
      wx.setStorageSync('searchHistory', history);
    } catch (err) {
      wx.hideLoading();
      console.error('[搜索失败]', err);
    }
  },

  // 点击搜索历史
  onHistoryTap(e) {
    const keyword = e.currentTarget.dataset.keyword;
    this.setData({ keyword });
    this.doSearch();
  },

  // 清除搜索历史
  clearHistory() {
    this.setData({ historyList: [] });
    wx.removeStorageSync('searchHistory');
  },

  // 去商家
  goMerchant(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/merchant/merchant?id=' + id });
  }
});
