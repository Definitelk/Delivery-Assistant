// ============================================
// 通用功能控制器
// 处理文件上传、高德地图API代理等
// ============================================
const axios = require('axios');
const config = require('../config');
const db = require('../config/database');
const { success, fail } = require('../utils/response');

// ============================================
// 上传单张图片
// ============================================
async function uploadSingle(req, res) {
  try {
    if (!req.file) {
      return fail(res, 400, '请选择要上传的图片');
    }

    // 构建可访问的URL路径
    const urlPath = '/uploads/' + req.file.path.split('uploads')[1].replace(/\\/g, '/');

    return success(res, {
      url: urlPath,
      filename: req.file.filename,
      size: req.file.size
    }, '上传成功');
  } catch (error) {
    console.error('[上传图片异常]', error);
    return fail(res, 500, '上传失败');
  }
}

// ============================================
// 上传多张图片
// ============================================
async function uploadMultiple(req, res) {
  try {
    if (!req.files || req.files.length === 0) {
      return fail(res, 400, '请选择要上传的图片');
    }

    const urls = req.files.map(file => ({
      url: '/uploads/' + file.path.split('uploads')[1].replace(/\\/g, '/'),
      filename: file.filename,
      size: file.size
    }));

    return success(res, { list: urls }, '上传成功');
  } catch (error) {
    console.error('[上传多图异常]', error);
    return fail(res, 500, '上传失败');
  }
}

// ============================================
// 获取公开的系统配置
// 返回前端需要的公开配置信息（不包含密钥等敏感信息）
// ============================================
async function getPublicConfig(req, res) {
  try {
    const configs = await db.query(
      "SELECT config_key, config_value FROM t_system_config WHERE config_key IN ('app_name', 'service_phone', 'about_us', 'new_user_discount', 'default_delivery_fee')"
    );

    const configMap = {};
    configs.forEach(c => {
      configMap[c.config_key] = c.config_value;
    });

    // 添加高德地图Key（前端需要的公开配置）
    configMap.amapKey = config.amap.key;
    configMap.amapJsKey = config.amap.jsKey;

    return success(res, configMap);
  } catch (error) {
    console.error('[获取系统配置异常]', error);
    return fail(res, 500, '获取配置失败');
  }
}

// ============================================
// 逆地理编码（经纬度转地址）
// 代理高德地图API，保护Key安全
// ============================================
async function regeo(req, res) {
  try {
    const { latitude, longitude } = req.query;

    if (!latitude || !longitude) {
      return fail(res, 400, '经纬度不能为空');
    }

    // 调用高德地图逆地理编码API
    const response = await axios.get('https://restapi.amap.com/v3/geocode/regeo', {
      params: {
        key: config.amap.key,
        location: longitude + ',' + latitude,
        radius: 1000,
        extensions: 'base'
      }
    });

    if (response.data.status === '1') {
      return success(res, {
        address: response.data.regeocode.formatted_address,
        addressComponent: response.data.regeocode.addressComponent,
        pois: response.data.regeocode.pois || []
      });
    } else {
      return fail(res, 502, '获取位置信息失败');
    }
  } catch (error) {
    console.error('[逆地理编码异常]', error);
    return fail(res, 500, '获取位置信息失败');
  }
}

// ============================================
// 地理编码（地址转经纬度）
// ============================================
async function geo(req, res) {
  try {
    const { address, city } = req.query;

    if (!address) {
      return fail(res, 400, '地址不能为空');
    }

    const response = await axios.get('https://restapi.amap.com/v3/geocode/geo', {
      params: {
        key: config.amap.key,
        address: address,
        city: city || ''
      }
    });

    if (response.data.status === '1' && response.data.geocodes.length > 0) {
      const geo = response.data.geocodes[0];
      const location = geo.location.split(',');
      return success(res, {
        address: geo.formatted_address,
        latitude: parseFloat(location[1]),
        longitude: parseFloat(location[0]),
        level: geo.level
      });
    } else {
      return fail(res, 502, '地址解析失败，请检查地址是否正确');
    }
  } catch (error) {
    console.error('[地理编码异常]', error);
    return fail(res, 500, '地址解析失败');
  }
}

// ============================================
// POI搜索（搜索附近的兴趣点）
// ============================================
async function searchPoi(req, res) {
  try {
    const { keyword, city, latitude, longitude } = req.query;

    if (!keyword) {
      return fail(res, 400, '搜索关键词不能为空');
    }

    const params = {
      key: config.amap.key,
      keywords: keyword,
      city: city || '全国',
      citylimit: 'true',
      offset: 20
    };

    if (latitude && longitude) {
      params.location = longitude + ',' + latitude;
      params.radius = 5000;
      params.sortrule = 'distance';
    }

    const response = await axios.get('https://restapi.amap.com/v3/place/text', {
      params: params
    });

    if (response.data.status === '1') {
      const pois = response.data.pois.map(poi => ({
        name: poi.name,
        address: poi.pname + poi.cityname + poi.adname + poi.address,
        latitude: parseFloat(poi.location.split(',')[1]),
        longitude: parseFloat(poi.location.split(',')[0]),
        distance: poi.distance || 0,
        type: poi.type
      }));
      return success(res, { list: pois, count: response.data.count });
    } else {
      return fail(res, 502, '搜索失败');
    }
  } catch (error) {
    console.error('[POI搜索异常]', error);
    return fail(res, 500, '搜索失败');
  }
}

module.exports = {
  uploadSingle,
  uploadMultiple,
  getPublicConfig,
  regeo,
  geo,
  searchPoi
};
