// ============================================
// API请求封装模块
// 封装wx.request，统一处理token、错误、加载状态
// ============================================

const app = getApp();

// ============================================
// 基础请求方法
// 参数：
//   url - 接口路径（不带baseUrl）
//   method - 请求方法 GET/POST/PUT/DELETE
//   data - 请求体数据
//   showLoading - 是否显示加载提示，默认true
// 返回：Promise
// ============================================
function request(url, method = 'GET', data = {}, showLoading = true) {
  if (showLoading) {
    wx.showLoading({ title: '加载中...', mask: true });
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url: app.globalData.baseUrl + url,
      method: method,
      data: data,
      header: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + (app.globalData.token || '')
      },
      success(res) {
        wx.hideLoading();

        if (res.statusCode === 200) {
          // 统一的响应格式 { code: 200, message: '', data: {} }
          if (res.data.code === 200) {
            resolve(res.data.data);
          } else if (res.data.code === 401) {
            // 登录过期，清除本地数据
            wx.removeStorageSync('token');
            wx.removeStorageSync('userInfo');
            app.globalData.token = '';
            app.globalData.userInfo = null;
            wx.showToast({ title: '登录已过期，请重新登录', icon: 'none' });
            setTimeout(() => {
              wx.navigateTo({ url: '/pages/login/login' });
            }, 1000);
            reject(new Error(res.data.message || '登录已过期'));
          } else {
            wx.showToast({ title: res.data.message, icon: 'none' });
            reject(new Error(res.data.message));
          }
        } else {
          wx.showToast({ title: '网络错误，请稍后再试', icon: 'none' });
          reject(new Error('HTTP状态码错误: ' + res.statusCode));
        }
      },
      fail(err) {
        wx.hideLoading();
        wx.showToast({ title: '网络连接失败，请检查网络', icon: 'none' });
        reject(err);
      }
    });
  });
}

// ============================================
// GET请求
// ============================================
function get(url, data = {}, showLoading = true) {
  return request(url, 'GET', data, showLoading);
}

// ============================================
// POST请求
// ============================================
function post(url, data = {}, showLoading = true) {
  return request(url, 'POST', data, showLoading);
}

// ============================================
// PUT请求
// ============================================
function put(url, data = {}, showLoading = true) {
  return request(url, 'PUT', data, showLoading);
}

// ============================================
// DELETE请求
// ============================================
function del(url, data = {}, showLoading = true) {
  return request(url, 'DELETE', data, showLoading);
}

// ============================================
// 上传文件
// ============================================
function uploadFile(filePath) {
  return new Promise((resolve, reject) => {
    wx.showLoading({ title: '上传中...' });
    wx.uploadFile({
      url: app.globalData.baseUrl + '/api/common/upload',
      filePath: filePath,
      name: 'image',
      header: {
        'Authorization': 'Bearer ' + (app.globalData.token || '')
      },
      success(res) {
        wx.hideLoading();
        try {
          const data = JSON.parse(res.data);
          if (data.code === 200) {
            resolve(data.data.url);
          } else {
            wx.showToast({ title: data.message, icon: 'none' });
            reject(new Error(data.message));
          }
        } catch (e) {
          wx.showToast({ title: '上传失败', icon: 'none' });
          reject(e);
        }
      },
      fail(err) {
        wx.hideLoading();
        wx.showToast({ title: '上传失败，请检查网络', icon: 'none' });
        reject(err);
      }
    });
  });
}

module.exports = {
  request,
  get,
  post,
  put,
  del,
  uploadFile
};
