// ============================================
// 订单配送追踪页
// 显示骑手位置和配送路线
// ============================================
const api = require('../../utils/api');

Page({
  data: {
    orderId: null,
    order: null,
    rider: null,
    merchant: null,
    addressSnapshot: null,
    markers: [],
    polyline: [],
    riderLat: 0,
    riderLng: 0,
    timer: null   // 定时刷新骑手位置
  },

  onLoad(options) {
    if (options.id) {
      this.setData({ orderId: options.id });
      this.loadTrackingData();
    }
  },

  onUnload() {
    // 清除定时器
    if (this.data.timer) {
      clearInterval(this.data.timer);
    }
  },

  // ============================================
  // 加载追踪数据
  // ============================================
  async loadTrackingData() {
    try {
      const data = await api.get('/api/order/tracking/' + this.data.orderId);
      const { order, rider, merchant, addressSnapshot } = data;

      // 构建地图标记点
      const markers = [];

      // 商家位置
      if (merchant && merchant.latitude && merchant.longitude) {
        markers.push({
          id: 1,
          latitude: parseFloat(merchant.latitude),
          longitude: parseFloat(merchant.longitude),
          title: '商家：' + merchant.name,
          iconPath: '/images/marker-merchant.png',
          width: 40,
          height: 40
        });
      }

      // 用户收货位置
      if (addressSnapshot && addressSnapshot.latitude && addressSnapshot.longitude) {
        markers.push({
          id: 2,
          latitude: parseFloat(addressSnapshot.latitude),
          longitude: parseFloat(addressSnapshot.longitude),
          title: '收货地址',
          iconPath: '/images/marker-address.png',
          width: 36,
          height: 36
        });
      }

      // 骑手位置
      if (rider && rider.latitude && rider.longitude) {
        markers.push({
          id: 3,
          latitude: parseFloat(rider.latitude),
          longitude: parseFloat(rider.longitude),
          title: '骑手：' + rider.real_name,
          iconPath: '/images/marker-rider.png',
          width: 44,
          height: 44
        });
        this.setData({
          riderLat: parseFloat(rider.latitude),
          riderLng: parseFloat(rider.longitude)
        });
      }

      this.setData({ order, rider, merchant, addressSnapshot, markers });

      // 如果订单在配送中，每10秒刷新骑手位置
      if (order.status === 5 && rider) {
        const timer = setInterval(() => {
          this.refreshRiderLocation();
        }, 10000);
        this.setData({ timer });
      }

    } catch (err) {
      console.error('[加载追踪数据失败]', err);
    }
  },

  // ============================================
  // 刷新骑手位置
  // ============================================
  async refreshRiderLocation() {
    try {
      const data = await api.get('/api/order/tracking/' + this.data.orderId);
      if (data.rider && data.rider.latitude && data.rider.longitude) {
        const markers = this.data.markers;
        // 更新骑手标记位置
        const riderMarker = markers.find(m => m.id === 3);
        if (riderMarker) {
          riderMarker.latitude = parseFloat(data.rider.latitude);
          riderMarker.longitude = parseFloat(data.rider.longitude);
        }
        this.setData({
          markers,
          riderLat: parseFloat(data.rider.latitude),
          riderLng: parseFloat(data.rider.longitude)
        });
      }
    } catch (err) {
      console.error('[刷新骑手位置失败]', err);
    }
  }
});
