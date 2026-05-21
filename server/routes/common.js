// ============================================
// 通用API路由
// 前缀：/api/common
// 处理文件上传、定位、系统配置等通用功能
// ============================================
const express = require('express');
const router = express.Router();
const commonController = require('../controllers/commonController');
const { singleImage, multipleImages } = require('../middleware/upload');

// ---------- 文件上传 ----------
// 上传单张图片
router.post('/upload', singleImage, commonController.uploadSingle);
// 上传多张图片
router.post('/upload-multiple', multipleImages, commonController.uploadMultiple);

// ---------- 系统配置 ----------
// 获取公开的系统配置（无需登录）
router.get('/config', commonController.getPublicConfig);

// ---------- 高德地图相关 ----------
// 逆地理编码（坐标转地址）
router.get('/location/regeo', commonController.regeo);
// 地理编码（地址转坐标）
router.get('/location/geo', commonController.geo);
// 搜索POI（地点搜索）
router.get('/location/search', commonController.searchPoi);

module.exports = router;
