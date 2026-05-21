// ============================================
// 通用工具函数模块
// ============================================
const crypto = require('crypto');
const dayjs = require('dayjs');
const db = require('../config/database');

// ============================================
// 生成订单号（格式：年月日时分秒 + 6位随机数）
// ============================================
function generateOrderNo() {
  const now = dayjs().format('YYYYMMDDHHmmss');
  const random = Math.floor(100000 + Math.random() * 900000);
  return now + random;
}

// ============================================
// 生成取餐码（4位随机数字）
// ============================================
function generatePickupCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

// ============================================
// 生成邀请码（6位随机字母数字）
// ============================================
function generateInviteCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// ============================================
// 生成随机验证码（6位数字）
// ============================================
function generateSmsCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// ============================================
// 计算两个经纬度坐标之间的距离（单位：米）
// 使用Haversine公式
// ============================================
function calcDistance(lat1, lng1, lat2, lng2) {
  const R = 6371000; // 地球半径（米）
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function toRadians(degrees) {
  return degrees * Math.PI / 180;
}

// ============================================
// 获取系统配置项的值
// ============================================
async function getConfigValue(key, defaultValue = '') {
  const row = await db.queryOne(
    'SELECT config_value FROM t_system_config WHERE config_key = ?',
    [key]
  );
  return row ? row.config_value : defaultValue;
}

// ============================================
// XSS防护：转义HTML特殊字符
// ============================================
function escapeHtml(str) {
  if (!str) return '';
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#x27;',
    '/': '&#x2F;'
  };
  return String(str).replace(/[&<>"'/]/g, function (s) {
    return map[s];
  });
}

// ============================================
// 手机号脱敏显示（中间4位替换为****）
// ============================================
function maskPhone(phone) {
  if (!phone || phone.length < 11) return phone;
  return phone.substring(0, 3) + '****' + phone.substring(7);
}

module.exports = {
  generateOrderNo,
  generatePickupCode,
  generateInviteCode,
  generateSmsCode,
  calcDistance,
  getConfigValue,
  escapeHtml,
  maskPhone
};
