// ============================================
// 权限认证中间件模块
// 支持三种角色：user(用户)、merchant(商家)、rider(骑手)、admin(管理员)
// 每个角色只能访问自己权限内的接口
// ============================================
const jwt = require('jsonwebtoken');
const config = require('../config');
const { fail } = require('../utils/response');
const db = require('../config/database');

// ============================================
// JWT Token验证中间件（通用）
// 从请求头 Authorization: Bearer <token> 中获取token
// 验证通过后将用户信息注入到 req.currentUser
// ============================================
function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return fail(res, 401, '未登录或登录已过期，请重新登录');
  }

  const token = authHeader.substring(7);

  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    // 将解析出的用户信息附加到请求对象上
    req.currentUser = decoded;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return fail(res, 401, '登录已过期，请重新登录');
    }
    return fail(res, 401, '无效的登录凭证');
  }
}

// ============================================
// 验证用户端（消费者）权限
// token中role必须为 'user'
// ============================================
function verifyUser(req, res, next) {
  verifyToken(req, res, () => {
    if (req.currentUser.role !== 'user') {
      return fail(res, 403, '无权限访问，请使用用户端小程序登录');
    }
    next();
  });
}

// ============================================
// 验证商家端权限
// token中role必须为 'merchant'
// ============================================
function verifyMerchant(req, res, next) {
  verifyToken(req, res, () => {
    if (req.currentUser.role !== 'merchant') {
      return fail(res, 403, '无权限访问，请使用商家端小程序登录');
    }
    next();
  });
}

// ============================================
// 验证骑手端权限
// token中role必须为 'rider'
// ============================================
function verifyRider(req, res, next) {
  verifyToken(req, res, () => {
    if (req.currentUser.role !== 'rider') {
      return fail(res, 403, '无权限访问，请使用骑手端小程序登录');
    }
    next();
  });
}

// ============================================
// 验证管理后台权限
// 用于Web管理后台，使用Session认证
// ============================================
async function verifyAdmin(req, res, next) {
  // Web管理后台使用Session认证
  if (!req.session || !req.session.adminId) {
    return fail(res, 401, '未登录，请先登录管理后台');
  }

  // 检查管理员账号是否仍然有效
  const admin = await db.queryOne(
    'SELECT id, username, nickname, role, status FROM t_admin WHERE id = ?',
    [req.session.adminId]
  );

  if (!admin || admin.status !== 1) {
    // 清除无效的session
    req.session.destroy();
    return fail(res, 401, '账号已被禁用，请联系超级管理员');
  }

  req.currentAdmin = admin;
  next();
}

// ============================================
// 验证超级管理员权限
// 某些敏感操作（如创建管理员）只有super角色才能执行
// ============================================
function verifySuperAdmin(req, res, next) {
  if (!req.currentAdmin || req.currentAdmin.role !== 'super') {
    return fail(res, 403, '无权限执行此操作，需要超级管理员权限');
  }
  next();
}

// ============================================
// 验证商家状态（审核通过且未下线）
// 用于商家端接口，确保只有审核通过的商家才能操作
// ============================================
async function verifyMerchantStatus(req, res, next) {
  const merchant = await db.queryOne(
    'SELECT id, status FROM t_merchant WHERE id = ?',
    [req.currentUser.merchantId]
  );

  if (!merchant) {
    return fail(res, 404, '商家信息不存在');
  }

  if (merchant.status === 0) {
    return fail(res, 403, '店铺正在审核中，请耐心等待');
  }

  if (merchant.status === 2) {
    return fail(res, 403, '店铺审核未通过');
  }

  if (merchant.status === 3) {
    return fail(res, 403, '店铺已下线');
  }

  next();
}

// ============================================
// 验证骑手状态（审核通过且在线）
// ============================================
async function verifyRiderStatus(req, res, next) {
  const rider = await db.queryOne(
    'SELECT id, status, online_status FROM t_rider WHERE id = ?',
    [req.currentUser.riderId]
  );

  if (!rider) {
    return fail(res, 404, '骑手信息不存在');
  }

  if (rider.status === 0) {
    return fail(res, 403, '骑手正在审核中，请耐心等待');
  }

  if (rider.status === 2) {
    return fail(res, 403, '骑手审核未通过');
  }

  if (rider.status === 3) {
    return fail(res, 403, '骑手账号已下线');
  }

  next();
}

module.exports = {
  verifyToken,
  verifyUser,
  verifyMerchant,
  verifyRider,
  verifyAdmin,
  verifySuperAdmin,
  verifyMerchantStatus,
  verifyRiderStatus
};
