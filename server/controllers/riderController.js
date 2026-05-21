// ============================================
// 骑手端控制器
// 处理骑手端小程序的所有业务逻辑
// ============================================
const jwt = require('jsonwebtoken');
const axios = require('axios');
const config = require('../config');
const db = require('../config/database');
const { success, fail, page } = require('../utils/response');
const { generateSmsCode, getConfigValue } = require('../utils/common');
const { sendLoginCode } = require('../utils/sms');

// ============================================
// 骑手微信授权登录
// ============================================
async function wechatLogin(req, res) {
  try {
    const { code } = req.body;

    if (!code) {
      return fail(res, 400, '缺少登录凭证code');
    }

    const wxUrl = 'https://api.weixin.qq.com/sns/jscode2session';
    const wxResponse = await axios.get(wxUrl, {
      params: {
        appid: config.wechat.rider.appId,
        secret: config.wechat.rider.appSecret,
        js_code: code,
        grant_type: 'authorization_code'
      }
    });

    const wxData = wxResponse.data;

    if (wxData.errcode) {
      console.error('[微信登录失败]', wxData);
      return fail(res, 400, '微信登录失败。错误码：' + wxData.errcode);
    }

    const { openid } = wxData;

    const rider = await db.queryOne(
      'SELECT * FROM t_rider WHERE openid = ?',
      [openid]
    );

    if (!rider) {
      return success(res, {
        isRegistered: false,
        openid: openid
      }, '未注册骑手账号');
    }

    if (rider.status === 0) {
      return success(res, {
        isRegistered: true,
        status: 'pending',
        auditRemark: rider.audit_remark
      }, '骑手正在审核中');
    }

    if (rider.status === 2) {
      return success(res, {
        isRegistered: true,
        status: 'rejected',
        auditRemark: rider.audit_remark
      }, '骑手审核未通过');
    }

    if (rider.status === 3) {
      return success(res, {
        isRegistered: true,
        status: 'disabled'
      }, '骑手账号已下线');
    }

    const token = jwt.sign(
      { riderId: rider.id, role: 'rider', openid: rider.openid },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );

    return success(res, {
      isRegistered: true,
      status: 'approved',
      token: token,
      riderInfo: {
        id: rider.id,
        realName: rider.real_name,
        avatar: rider.avatar,
        phone: rider.phone ? rider.phone.substring(0, 3) + '****' + rider.phone.substring(7) : '',
        rating: rider.rating,
        onlineStatus: rider.online_status,
        balance: rider.balance
      }
    }, '登录成功');

  } catch (error) {
    console.error('[骑手微信登录异常]', error);
    return fail(res, 500, '登录失败，请稍后再试');
  }
}

// ============================================
// 发送验证码
// ============================================
async function sendCode(req, res) {
  try {
    const { phone } = req.body;
    if (!phone || !/^1[3-9]\d{9}$/.test(phone)) {
      return fail(res, 400, '手机号格式不正确');
    }

    const recentSms = await db.queryOne(
      'SELECT id FROM t_sms_code WHERE phone = ? AND created_at > DATE_SUB(NOW(), INTERVAL 60 SECOND) LIMIT 1',
      [phone]
    );
    if (recentSms) {
      return fail(res, 429, '发送过于频繁，请60秒后再试');
    }

    const code = generateSmsCode();
    await db.insert(
      'INSERT INTO t_sms_code (phone, code, type, expire_time) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))',
      [phone, code, 'register']
    );

    await sendLoginCode(phone, code);

    return success(res, {}, '验证码发送成功');
  } catch (error) {
    console.error('[发送验证码异常]', error);
    return fail(res, 500, '发送验证码失败');
  }
}

// ============================================
// 骑手注册申请
// ============================================
async function register(req, res) {
  try {
    const {
      openid, phone, code, realName, idCard, vehicleType, vehiclePlate
    } = req.body;

    if (!openid || !phone || !code || !realName || !idCard) {
      return fail(res, 400, '必填信息不完整');
    }

    // 验证验证码
    const smsRecord = await db.queryOne(
      'SELECT * FROM t_sms_code WHERE phone = ? AND code = ? AND type = ? AND is_used = 0 AND expire_time > NOW() ORDER BY id DESC LIMIT 1',
      [phone, code, 'register']
    );
    if (!smsRecord) {
      return fail(res, 400, '验证码错误或已过期');
    }
    await db.execute('UPDATE t_sms_code SET is_used = 1 WHERE id = ?', [smsRecord.id]);

    // 检查是否已注册
    const existing = await db.queryOne(
      'SELECT id FROM t_rider WHERE openid = ? OR phone = ? OR id_card = ?',
      [openid, phone, idCard]
    );
    if (existing) {
      return fail(res, 409, '该微信、手机号或身份证号已注册');
    }

    // 处理上传的证件照片
    let idCardFront = '';
    let idCardBack = '';
    let healthCert = '';

    if (req.body.idCardFront) idCardFront = req.body.idCardFront;
    if (req.body.idCardBack) idCardBack = req.body.idCardBack;
    if (req.body.healthCert) healthCert = req.body.healthCert;

    const riderId = await db.insert(
      `INSERT INTO t_rider
      (openid, phone, real_name, id_card, id_card_front, id_card_back, health_cert, vehicle_type, vehicle_plate, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [openid, phone, realName, idCard, idCardFront, idCardBack, healthCert,
        vehicleType || 'electric', vehiclePlate || '']
    );

    return success(res, { id: riderId }, '注册申请已提交，请等待审核');
  } catch (error) {
    console.error('[骑手注册异常]', error);
    return fail(res, 500, '注册申请提交失败');
  }
}

// ============================================
// 获取骑手个人信息
// ============================================
async function getProfile(req, res) {
  try {
    const rider = await db.queryOne(
      'SELECT * FROM t_rider WHERE id = ?',
      [req.currentUser.riderId]
    );

    if (!rider) {
      return fail(res, 404, '骑手信息不存在');
    }

    // 手机号和身份证号脱敏
    rider.phone = rider.phone ? rider.phone.substring(0, 3) + '****' + rider.phone.substring(7) : '';
    rider.id_card = rider.id_card ? rider.id_card.substring(0, 4) + '**********' + rider.id_card.substring(14) : '';

    return success(res, { riderInfo: rider });
  } catch (error) {
    console.error('[获取骑手信息异常]', error);
    return fail(res, 500, '获取信息失败');
  }
}

// ============================================
// 更新骑手个人信息
// ============================================
async function updateProfile(req, res) {
  try {
    const { avatar, vehicleType, vehiclePlate } = req.body;
    const riderId = req.currentUser.riderId;

    const updates = [];
    const values = [];

    if (avatar !== undefined) { updates.push('avatar = ?'); values.push(avatar); }
    if (vehicleType !== undefined) { updates.push('vehicle_type = ?'); values.push(vehicleType); }
    if (vehiclePlate !== undefined) { updates.push('vehicle_plate = ?'); values.push(vehiclePlate); }

    if (updates.length === 0) {
      return fail(res, 400, '没有需要更新的信息');
    }

    values.push(riderId);
    await db.execute(
      `UPDATE t_rider SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    return success(res, {}, '更新成功');
  } catch (error) {
    console.error('[更新骑手信息异常]', error);
    return fail(res, 500, '更新信息失败');
  }
}

// ============================================
// 更新骑手实时位置
// ============================================
async function updateLocation(req, res) {
  try {
    const { latitude, longitude } = req.body;
    const riderId = req.currentUser.riderId;

    if (latitude === undefined || longitude === undefined) {
      return fail(res, 400, '位置信息不完整');
    }

    await db.execute(
      'UPDATE t_rider SET latitude = ?, longitude = ? WHERE id = ?',
      [latitude, longitude, riderId]
    );

    return success(res, {}, '位置已更新');
  } catch (error) {
    console.error('[更新位置异常]', error);
    return fail(res, 500, '更新位置失败');
  }
}

// ============================================
// 切换在线/离线状态
// ============================================
async function toggleOnlineStatus(req, res) {
  try {
    const { onlineStatus } = req.body;
    const riderId = req.currentUser.riderId;

    // onlineStatus: 0离线 1在线
    await db.execute(
      'UPDATE t_rider SET online_status = ? WHERE id = ?',
      [onlineStatus ? 1 : 0, riderId]
    );

    return success(res, {}, onlineStatus ? '已上线' : '已离线');
  } catch (error) {
    console.error('[切换在线状态异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 获取收入统计
// ============================================
async function getFinanceStats(req, res) {
  try {
    const riderId = req.currentUser.riderId;

    const stats = await db.queryOne(
      'SELECT balance, total_income, total_orders FROM t_rider WHERE id = ?',
      [riderId]
    );

    // 今日收入
    const todayIncome = await db.queryOne(
      "SELECT COALESCE(SUM(amount), 0) as income FROM t_withdraw WHERE user_type = 'rider' AND user_id = ? AND status = 3 AND DATE(audit_time) = CURDATE()",
      [riderId]
    );

    // 今日订单数（从订单日志中统计）
    const todayOrders = await db.queryOne(
      "SELECT COUNT(*) as count FROM t_order_log WHERE operator_type = 'rider' AND operator_id = ? AND action = '已送达' AND DATE(created_at) = CURDATE()",
      [riderId]
    );

    return success(res, {
      balance: stats.balance,
      totalIncome: stats.total_income,
      totalOrders: stats.total_orders,
      todayIncome: todayIncome.income,
      todayOrders: todayOrders.count
    });
  } catch (error) {
    console.error('[获取收入统计异常]', error);
    return fail(res, 500, '获取统计数据失败');
  }
}

// ============================================
// 获取收入流水
// ============================================
async function getFinanceRecords(req, res) {
  try {
    const riderId = req.currentUser.riderId;
    const { page: pageNum = 1, pageSize: ps = 20 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    const totalResult = await db.queryOne(
      'SELECT COUNT(*) as total FROM t_order WHERE rider_id = ? AND status = 6',
      [riderId]
    );

    const records = await db.query(
      `SELECT id, order_no, created_at
      FROM t_order
      WHERE rider_id = ? AND status = 6
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?`,
      [riderId, pageSize, offset]
    );

    // 每单佣金
    const commission = await getConfigValue('rider_delivery_commission', '4.00');
    records.forEach(r => {
      r.commission = parseFloat(commission);
    });

    return page(res, records, totalResult.total, parseInt(pageNum), pageSize);
  } catch (error) {
    console.error('[获取收入流水异常]', error);
    return fail(res, 500, '获取收入流水失败');
  }
}

// ============================================
// 提现申请
// ============================================
async function withdraw(req, res) {
  try {
    const { amount, accountType, accountInfo } = req.body;
    const riderId = req.currentUser.riderId;

    if (!amount || parseFloat(amount) <= 0) {
      return fail(res, 400, '请输入有效的提现金额');
    }

    const minWithdraw = parseFloat(await getConfigValue('min_withdraw_amount', '10.00'));
    if (parseFloat(amount) < minWithdraw) {
      return fail(res, 400, '最低提现金额为¥' + minWithdraw);
    }

    const rider = await db.queryOne(
      'SELECT balance FROM t_rider WHERE id = ?',
      [riderId]
    );

    if (parseFloat(amount) > parseFloat(rider.balance)) {
      return fail(res, 400, '余额不足，当前余额：¥' + rider.balance);
    }

    const withdrawFeeRate = parseFloat(await getConfigValue('withdraw_fee_rate', '0.6'));
    const fee = (parseFloat(amount) * withdrawFeeRate / 100).toFixed(2);
    const actualAmount = (parseFloat(amount) - parseFloat(fee)).toFixed(2);

    await db.insert(
      `INSERT INTO t_withdraw
      (user_type, user_id, amount, fee, actual_amount, account_type, account_info, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      ['rider', riderId, amount, fee, actualAmount, accountType || 'wechat', accountInfo || '']
    );

    return success(res, {}, '提现申请已提交，请等待审核');
  } catch (error) {
    console.error('[提现申请异常]', error);
    return fail(res, 500, '提现申请失败');
  }
}

// ============================================
// 获取提现记录
// ============================================
async function getWithdrawRecords(req, res) {
  try {
    const { page: pageNum = 1, pageSize: ps = 10 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    const totalResult = await db.queryOne(
      "SELECT COUNT(*) as total FROM t_withdraw WHERE user_type = 'rider' AND user_id = ?",
      [req.currentUser.riderId]
    );

    const records = await db.query(
      "SELECT * FROM t_withdraw WHERE user_type = 'rider' AND user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?",
      [req.currentUser.riderId, pageSize, offset]
    );

    return page(res, records, totalResult.total, parseInt(pageNum), pageSize);
  } catch (error) {
    console.error('[获取提现记录异常]', error);
    return fail(res, 500, '获取提现记录失败');
  }
}

// ============================================
// 获取接单统计数据
// ============================================
async function getStats(req, res) {
  try {
    const riderId = req.currentUser.riderId;

    const totalOrders = await db.queryOne(
      'SELECT COUNT(*) as count FROM t_order WHERE rider_id = ? AND status = 6',
      [riderId]
    );

    const todayOrders = await db.queryOne(
      'SELECT COUNT(*) as count FROM t_order WHERE rider_id = ? AND status = 6 AND DATE(actual_delivery_time) = CURDATE()',
      [riderId]
    );

    const rider = await db.queryOne(
      'SELECT rating, online_status FROM t_rider WHERE id = ?',
      [riderId]
    );

    return success(res, {
      totalOrders: totalOrders.count,
      todayOrders: todayOrders.count,
      rating: rider.rating,
      onlineStatus: rider.online_status
    });
  } catch (error) {
    console.error('[获取统计异常]', error);
    return fail(res, 500, '获取统计数据失败');
  }
}

module.exports = {
  wechatLogin,
  sendCode,
  register,
  getProfile,
  updateProfile,
  updateLocation,
  toggleOnlineStatus,
  getFinanceStats,
  getFinanceRecords,
  withdraw,
  getWithdrawRecords,
  getStats
};
