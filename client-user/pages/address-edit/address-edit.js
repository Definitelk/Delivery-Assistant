// ============================================
// 地址编辑页（新增/编辑）
// ============================================
const api = require('../../utils/api');

Page({
  data: {
    id: null,
    form: {
      contactName: '', contactPhone: '', gender: 1,
      province: '', city: '', district: '',
      address: '', houseNumber: '',
      latitude: 0, longitude: 0,
      tag: '', isDefault: false
    },
    isEdit: false
  },

  onLoad(options) {
    if (options.id) {
      this.setData({ id: options.id, isEdit: true });
      this.loadAddress(options.id);
    }
  },

  async loadAddress(id) {
    try {
      const data = await api.get('/api/user/address/' + id);
      const addr = data.address;
      this.setData({
        form: {
          contactName: addr.contact_name, contactPhone: addr.contact_phone,
          gender: addr.gender, province: addr.province, city: addr.city,
          district: addr.district, address: addr.address,
          houseNumber: addr.house_number,
          latitude: addr.latitude, longitude: addr.longitude,
          tag: addr.tag, isDefault: addr.is_default === 1
        }
      });
    } catch (err) {
      console.error('[加载地址失败]', err);
    }
  },

  // 使用微信原生地址选择
  chooseLocation() {
    wx.chooseLocation({
      success: (res) => {
        this.setData({
          'form.address': res.name || res.address,
          'form.latitude': res.latitude,
          'form.longitude': res.longitude
        });
        // 通过高德逆地理编码解析省市区
        api.get('/api/common/location/regeo', {
          latitude: res.latitude,
          longitude: res.longitude
        }).then(data => {
          if (data.addressComponent) {
            const comp = data.addressComponent;
            this.setData({
              'form.province': comp.province || '',
              'form.city': comp.city || '',
              'form.district': comp.district || ''
            });
          }
        }).catch(() => {});
      }
    });
  },

  // 表单字段绑定
  onFieldChange(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ ['form.' + field]: e.detail.value });
  },

  // 取快递标签选择
  onTagSelect(e) {
    this.setData({ 'form.tag': e.currentTarget.dataset.tag });
  },

  // 切换性别
  onGenderSelect(e) {
    this.setData({ 'form.gender': parseInt(e.currentTarget.dataset.gender) });
  },

  // 切换默认地址
  onDefaultToggle() {
    this.setData({ 'form.isDefault': !this.data.form.isDefault });
  },

  // 保存地址
  async saveAddress() {
    const f = this.data.form;
    if (!f.contactName) { wx.showToast({ title: '请输入联系人姓名', icon: 'none' }); return; }
    if (!f.contactPhone || f.contactPhone.length !== 11) { wx.showToast({ title: '请输入正确的手机号', icon: 'none' }); return; }
    if (!f.address) { wx.showToast({ title: '请选择地址', icon: 'none' }); return; }

    try {
      const data = {
        contactName: f.contactName, contactPhone: f.contactPhone, gender: f.gender,
        province: f.province, city: f.city, district: f.district,
        address: f.address, houseNumber: f.houseNumber,
        latitude: f.latitude, longitude: f.longitude,
        tag: f.tag, isDefault: f.isDefault
      };

      if (this.data.isEdit) {
        await api.put('/api/user/address/' + this.data.id, data);
      } else {
        await api.post('/api/user/address', data);
      }

      wx.showToast({ title: '保存成功', icon: 'success' });
      setTimeout(() => wx.navigateBack(), 1000);
    } catch (err) {
      console.error('[保存地址失败]', err);
    }
  }
});
