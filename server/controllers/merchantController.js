// ============================================
// 商家端控制器
// 处理商家端小程序的所有业务逻辑
// ============================================
const jwt = require('jsonwebtoken');
const axios = require('axios');
const config = require('../config');
const db = require('../config/database');
const { success, fail, page } = require('../utils/response');
const { generateSmsCode, getConfigValue } = require('../utils/common');
const { sendLoginCode } = require('../utils/sms');

// ============================================
// 商家微信授权登录
// ============================================
async function wechatLogin(req, res) {
  try {
    const { code } = req.body;

    if (!code) {
      return fail(res, 400, '缺少登录凭证code');
    }

    // 调用微信接口换取openid
    const wxUrl = 'https://api.weixin.qq.com/sns/jscode2session';
    const wxResponse = await axios.get(wxUrl, {
      params: {
        appid: config.wechat.merchant.appId,
        secret: config.wechat.merchant.appSecret,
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

    // 查找商家
    const merchant = await db.queryOne(
      'SELECT * FROM t_merchant WHERE openid = ?',
      [openid]
    );

    if (!merchant) {
      return success(res, {
        isRegistered: false,
        openid: openid
      }, '未注册商家账号');
    }

    if (merchant.status === 0) {
      return success(res, {
        isRegistered: true,
        status: 'pending',
        auditRemark: merchant.audit_remark
      }, '店铺正在审核中');
    }

    if (merchant.status === 2) {
      return success(res, {
        isRegistered: true,
        status: 'rejected',
        auditRemark: merchant.audit_remark
      }, '店铺审核未通过');
    }

    // 生成JWT Token
    const token = jwt.sign(
      { merchantId: merchant.id, role: 'merchant', openid: merchant.openid },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );

    return success(res, {
      isRegistered: true,
      status: 'approved',
      token: token,
      shopInfo: {
        id: merchant.id,
        name: merchant.name,
        logo: merchant.logo,
        status: merchant.status
      }
    }, '登录成功');

  } catch (error) {
    console.error('[商家微信登录异常]', error);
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
// 商家入驻申请
// ============================================
async function register(req, res) {
  try {
    const {
      openid, phone, code, name, categoryId, description,
      province, city, district, address, latitude, longitude,
      businessHoursStart, businessHoursEnd
    } = req.body;

    if (!openid || !phone || !code || !name || !categoryId) {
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
      'SELECT id FROM t_merchant WHERE openid = ? OR phone = ?',
      [openid, phone]
    );
    if (existing) {
      return fail(res, 409, '该微信号或手机号已注册');
    }

    // 处理上传的图片（营业执照、食品经营许可证）
    let businessLicense = '';
    let foodLicense = '';
    if (req.files) {
      if (req.files['businessLicense']) {
        businessLicense = '/uploads/' + req.files['businessLicense'][0].path.split('uploads')[1].replace(/\\/g, '/');
      }
      if (req.files['foodLicense']) {
        foodLicense = '/uploads/' + req.files['foodLicense'][0].path.split('uploads')[1].replace(/\\/g, '/');
      }
    }

    // 获取上传的图片URL（如果前端直接传URL）
    if (req.body.businessLicense && !businessLicense) businessLicense = req.body.businessLicense;
    if (req.body.foodLicense && !foodLicense) foodLicense = req.body.foodLicense;

    const merchantId = await db.insert(
      `INSERT INTO t_merchant
      (openid, phone, name, category_id, description, business_license, food_license,
      province, city, district, address, latitude, longitude,
      business_hours_start, business_hours_end, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [openid, phone, name, categoryId, description || '', businessLicense, foodLicense,
        province || '', city || '', district || '', address || '',
        latitude || 0, longitude || 0,
        businessHoursStart || '08:00:00', businessHoursEnd || '22:00:00']
    );

    return success(res, { id: merchantId }, '入驻申请已提交，请等待审核');

  } catch (error) {
    console.error('[商家入驻异常]', error);
    return fail(res, 500, '入驻申请提交失败');
  }
}

// ============================================
// 获取店铺信息
// ============================================
async function getShopInfo(req, res) {
  try {
    const merchant = await db.queryOne(
      'SELECT * FROM t_merchant WHERE id = ?',
      [req.currentUser.merchantId]
    );

    if (!merchant) {
      return fail(res, 404, '店铺不存在');
    }

    return success(res, { shopInfo: merchant });
  } catch (error) {
    console.error('[获取店铺信息异常]', error);
    return fail(res, 500, '获取店铺信息失败');
  }
}

// ============================================
// 更新店铺信息
// ============================================
async function updateShopInfo(req, res) {
  try {
    const merchantId = req.currentUser.merchantId;
    const {
      name, description, announcement, logo, cover,
      businessHoursStart, businessHoursEnd, deliveryRadius,
      deliveryFee, minOrderAmount, packingFee
    } = req.body;

    const updates = [];
    const values = [];

    if (name !== undefined) { updates.push('name = ?'); values.push(name); }
    if (description !== undefined) { updates.push('description = ?'); values.push(description); }
    if (announcement !== undefined) { updates.push('announcement = ?'); values.push(announcement); }
    if (logo !== undefined) { updates.push('logo = ?'); values.push(logo); }
    if (cover !== undefined) { updates.push('cover = ?'); values.push(cover); }
    if (businessHoursStart !== undefined) { updates.push('business_hours_start = ?'); values.push(businessHoursStart); }
    if (businessHoursEnd !== undefined) { updates.push('business_hours_end = ?'); values.push(businessHoursEnd); }
    if (deliveryRadius !== undefined) { updates.push('delivery_radius = ?'); values.push(deliveryRadius); }
    if (deliveryFee !== undefined) { updates.push('delivery_fee = ?'); values.push(deliveryFee); }
    if (minOrderAmount !== undefined) { updates.push('min_order_amount = ?'); values.push(minOrderAmount); }
    if (packingFee !== undefined) { updates.push('packing_fee = ?'); values.push(packingFee); }

    if (updates.length === 0) {
      return fail(res, 400, '没有需要更新的信息');
    }

    values.push(merchantId);
    await db.execute(
      `UPDATE t_merchant SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    return success(res, {}, '更新成功');
  } catch (error) {
    console.error('[更新店铺信息异常]', error);
    return fail(res, 500, '更新店铺信息失败');
  }
}

// ============================================
// 获取店铺统计数据
// ============================================
async function getShopStats(req, res) {
  try {
    const merchantId = req.currentUser.merchantId;

    // 今日统计
    const todayStats = await db.queryOne(
      `SELECT
        COUNT(*) as totalOrders,
        COALESCE(SUM(CASE WHEN status = 6 THEN pay_amount ELSE 0 END), 0) as totalIncome,
        COALESCE(SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END), 0) as pendingOrders,
        COALESCE(SUM(CASE WHEN status IN (3,4) THEN 1 ELSE 0 END), 0) as newOrders
      FROM t_order
      WHERE merchant_id = ? AND DATE(created_at) = CURDATE() AND status != 99`,
      [merchantId]
    );

    // 本月统计
    const monthStats = await db.queryOne(
      `SELECT
        COUNT(*) as totalOrders,
        COALESCE(SUM(CASE WHEN status = 6 THEN pay_amount ELSE 0 END), 0) as totalIncome
      FROM t_order
      WHERE merchant_id = ? AND YEAR(created_at) = YEAR(NOW()) AND MONTH(created_at) = MONTH(NOW()) AND status != 99`,
      [merchantId]
    );

    // 商品数量
    const goodsCount = await db.queryOne(
      'SELECT COUNT(*) as count FROM t_goods WHERE merchant_id = ? AND status = 1',
      [merchantId]
    );

    return success(res, {
      today: todayStats,
      month: monthStats,
      goodsCount: goodsCount.count
    });

  } catch (error) {
    console.error('[获取店铺统计异常]', error);
    return fail(res, 500, '获取统计数据失败');
  }
}

// ============================================
// 获取商品分类列表
// ============================================
async function getCategories(req, res) {
  try {
    const categories = await db.query(
      'SELECT * FROM t_goods_category WHERE merchant_id = ? ORDER BY sort ASC',
      [req.currentUser.merchantId]
    );
    return success(res, { list: categories });
  } catch (error) {
    console.error('[获取分类异常]', error);
    return fail(res, 500, '获取分类失败');
  }
}

// ============================================
// 添加商品分类
// ============================================
async function addCategory(req, res) {
  try {
    const { name, sort } = req.body;
    if (!name) {
      return fail(res, 400, '分类名称不能为空');
    }

    const id = await db.insert(
      'INSERT INTO t_goods_category (merchant_id, name, sort) VALUES (?, ?, ?)',
      [req.currentUser.merchantId, name, sort || 0]
    );

    return success(res, { id }, '添加成功');
  } catch (error) {
    console.error('[添加分类异常]', error);
    return fail(res, 500, '添加分类失败');
  }
}

// ============================================
// 更新商品分类
// ============================================
async function updateCategory(req, res) {
  try {
    const { name, sort } = req.body;

    await db.execute(
      'UPDATE t_goods_category SET name = ?, sort = ? WHERE id = ? AND merchant_id = ?',
      [name, sort || 0, req.params.id, req.currentUser.merchantId]
    );

    return success(res, {}, '更新成功');
  } catch (error) {
    console.error('[更新分类异常]', error);
    return fail(res, 500, '更新分类失败');
  }
}

// ============================================
// 删除商品分类
// ============================================
async function deleteCategory(req, res) {
  try {
    await db.execute(
      'DELETE FROM t_goods_category WHERE id = ? AND merchant_id = ?',
      [req.params.id, req.currentUser.merchantId]
    );
    return success(res, {}, '删除成功');
  } catch (error) {
    console.error('[删除分类异常]', error);
    return fail(res, 500, '删除分类失败');
  }
}

// ============================================
// 获取商品列表
// ============================================
async function getGoods(req, res) {
  try {
    const { categoryId, status, keyword } = req.query;
    const merchantId = req.currentUser.merchantId;

    let whereClause = 'WHERE merchant_id = ?';
    let params = [merchantId];

    if (categoryId) {
      whereClause += ' AND category_id = ?';
      params.push(categoryId);
    }
    if (status !== undefined && status !== '') {
      whereClause += ' AND status = ?';
      params.push(status);
    }
    if (keyword) {
      whereClause += ' AND name LIKE ?';
      params.push('%' + keyword + '%');
    }

    const goods = await db.query(
      `SELECT * FROM t_goods ${whereClause} ORDER BY sort ASC, created_at DESC`,
      params
    );

    // 解析规格JSON
    goods.forEach(g => {
      if (g.specs) {
        try { g.specs = JSON.parse(g.specs); } catch (e) { g.specs = []; }
      }
    });

    return success(res, { list: goods });
  } catch (error) {
    console.error('[获取商品列表异常]', error);
    return fail(res, 500, '获取商品列表失败');
  }
}

// ============================================
// 获取单个商品详情
// ============================================
async function getGoodsDetail(req, res) {
  try {
    const goods = await db.queryOne(
      'SELECT * FROM t_goods WHERE id = ? AND merchant_id = ?',
      [req.params.id, req.currentUser.merchantId]
    );
    if (!goods) {
      return fail(res, 404, '商品不存在');
    }
    if (goods.specs) {
      try { goods.specs = JSON.parse(goods.specs); } catch (e) { goods.specs = []; }
    }
    return success(res, { goods });
  } catch (error) {
    console.error('[获取商品详情异常]', error);
    return fail(res, 500, '获取商品详情失败');
  }
}

// ============================================
// 添加商品
// ============================================
async function addGoods(req, res) {
  try {
    const { categoryId, name, image, description, price, originalPrice, stock, specs, isRecommend, sort } = req.body;

    if (!name || !price) {
      return fail(res, 400, '商品名称和价格不能为空');
    }

    const goodsId = await db.insert(
      `INSERT INTO t_goods
      (merchant_id, category_id, name, image, description, price, original_price, stock, specs, is_recommend, sort)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.currentUser.merchantId,
        categoryId || 0,
        name,
        image || '',
        description || '',
        parseFloat(price) || 0,
        parseFloat(originalPrice) || 0,
        parseInt(stock) || 0,
        JSON.stringify(specs || []),
        isRecommend ? 1 : 0,
        sort || 0
      ]
    );

    return success(res, { id: goodsId }, '添加成功');
  } catch (error) {
    console.error('[添加商品异常]', error);
    return fail(res, 500, '添加商品失败');
  }
}

// ============================================
// 更新商品
// ============================================
async function updateGoods(req, res) {
  try {
    const goodsId = req.params.id;
    const merchantId = req.currentUser.merchantId;

    // 验证商品所有权
    const goods = await db.queryOne(
      'SELECT id FROM t_goods WHERE id = ? AND merchant_id = ?',
      [goodsId, merchantId]
    );
    if (!goods) {
      return fail(res, 404, '商品不存在');
    }

    const { categoryId, name, image, description, price, originalPrice, stock, specs, isRecommend, sort } = req.body;

    const updates = [];
    const values = [];

    if (categoryId !== undefined) { updates.push('category_id = ?'); values.push(categoryId); }
    if (name !== undefined) { updates.push('name = ?'); values.push(name); }
    if (image !== undefined) { updates.push('image = ?'); values.push(image); }
    if (description !== undefined) { updates.push('description = ?'); values.push(description); }
    if (price !== undefined) { updates.push('price = ?'); values.push(parseFloat(price)); }
    if (originalPrice !== undefined) { updates.push('original_price = ?'); values.push(parseFloat(originalPrice)); }
    if (stock !== undefined) { updates.push('stock = ?'); values.push(parseInt(stock)); }
    if (specs !== undefined) { updates.push('specs = ?'); values.push(JSON.stringify(specs)); }
    if (isRecommend !== undefined) { updates.push('is_recommend = ?'); values.push(isRecommend ? 1 : 0); }
    if (sort !== undefined) { updates.push('sort = ?'); values.push(sort); }

    if (updates.length === 0) {
      return fail(res, 400, '没有需要更新的信息');
    }

    values.push(goodsId, merchantId);
    await db.execute(
      `UPDATE t_goods SET ${updates.join(', ')} WHERE id = ? AND merchant_id = ?`,
      values
    );

    return success(res, {}, '更新成功');
  } catch (error) {
    console.error('[更新商品异常]', error);
    return fail(res, 500, '更新商品失败');
  }
}

// ============================================
// 删除商品
// ============================================
async function deleteGoods(req, res) {
  try {
    await db.execute(
      'DELETE FROM t_goods WHERE id = ? AND merchant_id = ?',
      [req.params.id, req.currentUser.merchantId]
    );
    return success(res, {}, '删除成功');
  } catch (error) {
    console.error('[删除商品异常]', error);
    return fail(res, 500, '删除商品失败');
  }
}

// ============================================
// 商品上下架
// ============================================
async function updateGoodsStatus(req, res) {
  try {
    const { status } = req.body;

    await db.execute(
      'UPDATE t_goods SET status = ? WHERE id = ? AND merchant_id = ?',
      [status ? 1 : 0, req.params.id, req.currentUser.merchantId]
    );

    return success(res, {}, status ? '已上架' : '已下架');
  } catch (error) {
    console.error('[上下架异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 获取收入流水
// ============================================
async function getFinanceRecords(req, res) {
  try {
    const merchantId = req.currentUser.merchantId;
    const { page: pageNum = 1, pageSize: ps = 20 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    const totalResult = await db.queryOne(
      'SELECT COUNT(*) as total FROM t_order WHERE merchant_id = ? AND status = 6',
      [merchantId]
    );

    const records = await db.query(
      `SELECT id as order_id, order_no, total_amount, delivery_fee, discount_amount,
      pay_amount, created_at, commission_rate
      FROM t_order
      WHERE merchant_id = ? AND status = 6
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?`,
      [merchantId, pageSize, offset]
    );

    return page(res, records, totalResult.total, parseInt(pageNum), pageSize);
  } catch (error) {
    console.error('[获取收入流水异常]', error);
    return fail(res, 500, '获取收入流水失败');
  }
}

// ============================================
// 获取收入统计
// ============================================
async function getFinanceStats(req, res) {
  try {
    const merchantId = req.currentUser.merchantId;

    const stats = await db.queryOne(
      `SELECT
        COALESCE(SUM(pay_amount), 0) as totalIncome,
        COUNT(*) as totalOrders
      FROM t_order
      WHERE merchant_id = ? AND status = 6`,
      [merchantId]
    );

    const todayStats = await db.queryOne(
      `SELECT
        COALESCE(SUM(pay_amount), 0) as todayIncome,
        COUNT(*) as todayOrders
      FROM t_order
      WHERE merchant_id = ? AND status = 6 AND DATE(created_at) = CURDATE()`,
      [merchantId]
    );

    // 可提现余额（商家余额等于已结算订单总额减去佣金）
    const balance = await db.queryOne(
      `SELECT COALESCE(SUM(pay_amount * (100 - ?) / 100), 0) as balance
      FROM t_order WHERE merchant_id = ? AND status = 6`,
      [await getConfigValue('platform_commission_rate', '18'), merchantId]
    );

    return success(res, {
      totalIncome: stats.totalIncome,
      totalOrders: stats.totalOrders,
      todayIncome: todayStats.todayIncome,
      todayOrders: todayStats.todayOrders,
      balance: balance.balance
    });
  } catch (error) {
    console.error('[获取财务统计异常]', error);
    return fail(res, 500, '获取财务统计失败');
  }
}

// ============================================
// 提现申请
// ============================================
async function withdraw(req, res) {
  try {
    const { amount, accountType, accountInfo } = req.body;
    const merchantId = req.currentUser.merchantId;

    if (!amount || parseFloat(amount) <= 0) {
      return fail(res, 400, '请输入有效的提现金额');
    }

    const minWithdraw = parseFloat(await getConfigValue('min_withdraw_amount', '10.00'));
    if (parseFloat(amount) < minWithdraw) {
      return fail(res, 400, '最低提现金额为¥' + minWithdraw);
    }

    // 计算可提现余额
    const commissionRate = parseFloat(await getConfigValue('platform_commission_rate', '18'));
    const balanceResult = await db.queryOne(
      `SELECT COALESCE(SUM(pay_amount * (100 - ?) / 100), 0) as balance
      FROM t_order WHERE merchant_id = ? AND status = 6`,
      [commissionRate, merchantId]
    );

    // 减去已提现金额
    const withdrawnResult = await db.queryOne(
      `SELECT COALESCE(SUM(amount), 0) as withdrawn
      FROM t_withdraw WHERE user_type = 'merchant' AND user_id = ? AND status IN (0, 1, 3)`,
      [merchantId]
    );

    const availableBalance = parseFloat(balanceResult.balance) - parseFloat(withdrawnResult.withdrawn);

    if (parseFloat(amount) > availableBalance) {
      return fail(res, 400, '可提现余额不足，当前可提现：¥' + availableBalance.toFixed(2));
    }

    const withdrawFeeRate = parseFloat(await getConfigValue('withdraw_fee_rate', '0.6'));
    const fee = (parseFloat(amount) * withdrawFeeRate / 100).toFixed(2);
    const actualAmount = (parseFloat(amount) - parseFloat(fee)).toFixed(2);

    const withdrawId = await db.insert(
      `INSERT INTO t_withdraw
      (user_type, user_id, amount, fee, actual_amount, account_type, account_info, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      ['merchant', merchantId, amount, fee, actualAmount, accountType || 'wechat', accountInfo || '']
    );

    return success(res, { id: withdrawId }, '提现申请已提交，请等待审核');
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
      "SELECT COUNT(*) as total FROM t_withdraw WHERE user_type = 'merchant' AND user_id = ?",
      [req.currentUser.merchantId]
    );

    const records = await db.query(
      "SELECT * FROM t_withdraw WHERE user_type = 'merchant' AND user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?",
      [req.currentUser.merchantId, pageSize, offset]
    );

    return page(res, records, totalResult.total, parseInt(pageNum), pageSize);
  } catch (error) {
    console.error('[获取提现记录异常]', error);
    return fail(res, 500, '获取提现记录失败');
  }
}

// ============================================
// 获取评价列表
// ============================================
async function getEvaluations(req, res) {
  try {
    const { page: pageNum = 1, pageSize: ps = 10 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    const totalResult = await db.queryOne(
      'SELECT COUNT(*) as total FROM t_evaluation WHERE merchant_id = ?',
      [req.currentUser.merchantId]
    );

    const evaluations = await db.query(
      `SELECT e.*, u.nickname, u.avatar
      FROM t_evaluation e
      LEFT JOIN t_user u ON e.user_id = u.id
      WHERE e.merchant_id = ?
      ORDER BY e.created_at DESC
      LIMIT ? OFFSET ?`,
      [req.currentUser.merchantId, pageSize, offset]
    );

    evaluations.forEach(ev => {
      if (ev.is_anonymous) {
        ev.nickname = '匿名用户';
        ev.avatar = '';
      }
      if (ev.images) {
        try { ev.images = JSON.parse(ev.images); } catch (e) { ev.images = []; }
      }
    });

    return page(res, evaluations, totalResult.total, parseInt(pageNum), pageSize);
  } catch (error) {
    console.error('[获取评价列表异常]', error);
    return fail(res, 500, '获取评价列表失败');
  }
}

// ============================================
// 回复评价
// ============================================
async function replyEvaluation(req, res) {
  try {
    const { evaluationId, content } = req.body;

    if (!content) {
      return fail(res, 400, '回复内容不能为空');
    }

    const evaluation = await db.queryOne(
      'SELECT * FROM t_evaluation WHERE id = ? AND merchant_id = ?',
      [evaluationId, req.currentUser.merchantId]
    );
    if (!evaluation) {
      return fail(res, 404, '评价不存在');
    }
    if (evaluation.reply_content) {
      return fail(res, 400, '已回复过该评价');
    }

    await db.execute(
      'UPDATE t_evaluation SET reply_content = ?, reply_time = NOW() WHERE id = ?',
      [content, evaluationId]
    );

    return success(res, {}, '回复成功');
  } catch (error) {
    console.error('[回复评价异常]', error);
    return fail(res, 500, '回复失败');
  }
}

module.exports = {
  wechatLogin,
  sendCode,
  register,
  getShopInfo,
  updateShopInfo,
  getShopStats,
  getCategories,
  addCategory,
  updateCategory,
  deleteCategory,
  getGoods,
  getGoodsDetail,
  addGoods,
  updateGoods,
  deleteGoods,
  updateGoodsStatus,
  getFinanceRecords,
  getFinanceStats,
  withdraw,
  getWithdrawRecords,
  getEvaluations,
  replyEvaluation
};
