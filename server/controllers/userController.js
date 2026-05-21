// ============================================
// 用户端控制器
// 处理用户端小程序的所有业务逻辑
// ============================================
const jwt = require('jsonwebtoken');
const axios = require('axios');
const config = require('../config');
const db = require('../config/database');
const { success, fail, page } = require('../utils/response');
const { generateInviteCode, generateSmsCode, calcDistance, getConfigValue } = require('../utils/common');
const { sendLoginCode } = require('../utils/sms');

// ============================================
// 微信授权登录
// 通过小程序传来的code，向微信服务器换取openid和session_key
// ============================================
async function wechatLogin(req, res) {
  try {
    const { code, nickname, avatar } = req.body;

    if (!code) {
      return fail(res, 400, '缺少登录凭证code');
    }

    // 调用微信接口换取openid和session_key
    const wxUrl = 'https://api.weixin.qq.com/sns/jscode2session';
    const wxResponse = await axios.get(wxUrl, {
      params: {
        appid: config.wechat.user.appId,
        secret: config.wechat.user.appSecret,
        js_code: code,
        grant_type: 'authorization_code'
      }
    });

    const wxData = wxResponse.data;

    // 微信接口返回错误
    if (wxData.errcode) {
      console.error('[微信登录失败]', wxData);
      return fail(res, 400, '微信登录失败，请重试。错误码：' + wxData.errcode);
    }

    const { openid, unionid } = wxData;

    // 查找或创建用户
    let user = await db.queryOne(
      'SELECT * FROM t_user WHERE openid = ?',
      [openid]
    );

    if (!user) {
      // 新用户注册，生成唯一邀请码
      let inviteCode = generateInviteCode();
      // 确保邀请码不重复
      while (await db.queryOne('SELECT id FROM t_user WHERE invite_code = ?', [inviteCode])) {
        inviteCode = generateInviteCode();
      }

      const userId = await db.insert(
        'INSERT INTO t_user (openid, unionid, nickname, avatar, invite_code) VALUES (?, ?, ?, ?, ?)',
        [openid, unionid || '', nickname || '', avatar || '', inviteCode]
      );
      user = await db.queryOne('SELECT * FROM t_user WHERE id = ?', [userId]);
    } else {
      // 更新用户信息
      await db.execute(
        'UPDATE t_user SET nickname = ?, avatar = ?, last_login_time = NOW() WHERE id = ?',
        [nickname || user.nickname, avatar || user.avatar, user.id]
      );
      user.nickname = nickname || user.nickname;
      user.avatar = avatar || user.avatar;
    }

    // 检查用户是否被禁用
    if (user.status === 0) {
      return fail(res, 403, '账号已被禁用，请联系客服');
    }

    // 生成JWT Token
    const token = jwt.sign(
      { userId: user.id, role: 'user', openid: user.openid },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );

    // 返回用户信息（不包含敏感字段）
    return success(res, {
      token: token,
      userInfo: {
        id: user.id,
        nickname: user.nickname,
        avatar: user.avatar,
        phone: user.phone ? user.phone.substring(0, 3) + '****' + user.phone.substring(7) : '',
        hasPhone: !!user.phone,
        inviteCode: user.invite_code
      }
    }, '登录成功');

  } catch (error) {
    console.error('[微信登录异常]', error);
    return fail(res, 500, '服务器内部错误，请稍后再试');
  }
}

// ============================================
// 手机号验证码登录
// ============================================
async function phoneLogin(req, res) {
  try {
    const { phone, code } = req.body;

    if (!phone || !code) {
      return fail(res, 400, '手机号和验证码不能为空');
    }

    // 验证手机号格式
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      return fail(res, 400, '手机号格式不正确');
    }

    // 验证验证码
    const smsRecord = await db.queryOne(
      'SELECT * FROM t_sms_code WHERE phone = ? AND code = ? AND type = ? AND is_used = 0 AND expire_time > NOW() ORDER BY id DESC LIMIT 1',
      [phone, code, 'login']
    );

    if (!smsRecord) {
      return fail(res, 400, '验证码错误或已过期');
    }

    // 标记验证码已使用
    await db.execute('UPDATE t_sms_code SET is_used = 1 WHERE id = ?', [smsRecord.id]);

    // 查找或创建用户（通过手机号匹配）
    let user = await db.queryOne('SELECT * FROM t_user WHERE phone = ?', [phone]);

    if (!user) {
      // 新用户，创建账号
      let inviteCode = generateInviteCode();
      while (await db.queryOne('SELECT id FROM t_user WHERE invite_code = ?', [inviteCode])) {
        inviteCode = generateInviteCode();
      }

      const userId = await db.insert(
        'INSERT INTO t_user (phone, nickname, invite_code) VALUES (?, ?, ?)',
        [phone, '用户' + phone.substring(7), inviteCode]
      );
      user = await db.queryOne('SELECT * FROM t_user WHERE id = ?', [userId]);
    }

    if (user.status === 0) {
      return fail(res, 403, '账号已被禁用，请联系客服');
    }

    // 生成JWT Token
    const token = jwt.sign(
      { userId: user.id, role: 'user', openid: user.openid, phone: user.phone },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );

    return success(res, {
      token: token,
      userInfo: {
        id: user.id,
        nickname: user.nickname,
        avatar: user.avatar,
        phone: user.phone ? user.phone.substring(0, 3) + '****' + user.phone.substring(7) : '',
        hasPhone: !!user.phone,
        inviteCode: user.invite_code
      }
    }, '登录成功');

  } catch (error) {
    console.error('[手机号登录异常]', error);
    return fail(res, 500, '服务器内部错误，请稍后再试');
  }
}

// ============================================
// 发送短信验证码
// ============================================
async function sendCode(req, res) {
  try {
    const { phone, type } = req.body;

    if (!phone) {
      return fail(res, 400, '手机号不能为空');
    }

    if (!/^1[3-9]\d{9}$/.test(phone)) {
      return fail(res, 400, '手机号格式不正确');
    }

    // 检查发送频率限制（60秒内只能发送一次）
    const recentSms = await db.queryOne(
      'SELECT id FROM t_sms_code WHERE phone = ? AND created_at > DATE_SUB(NOW(), INTERVAL 60 SECOND) ORDER BY id DESC LIMIT 1',
      [phone]
    );

    if (recentSms) {
      return fail(res, 429, '发送过于频繁，请60秒后再试');
    }

    // 生成验证码
    const code = generateSmsCode();

    // 保存验证码到数据库
    await db.insert(
      'INSERT INTO t_sms_code (phone, code, type, expire_time) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))',
      [phone, code, type || 'login']
    );

    // 发送短信
    await sendLoginCode(phone, code);

    return success(res, {}, '验证码发送成功');

  } catch (error) {
    console.error('[发送验证码异常]', error);
    return fail(res, 500, '发送验证码失败，请稍后再试');
  }
}

// ============================================
// 绑定手机号（微信登录后的用户绑定手机号）
// ============================================
async function bindPhone(req, res) {
  try {
    const { phone, code } = req.body;
    const userId = req.currentUser.userId;

    if (!phone || !code) {
      return fail(res, 400, '手机号和验证码不能为空');
    }

    // 验证验证码
    const smsRecord = await db.queryOne(
      'SELECT * FROM t_sms_code WHERE phone = ? AND code = ? AND type = ? AND is_used = 0 AND expire_time > NOW() ORDER BY id DESC LIMIT 1',
      [phone, code, 'login']
    );

    if (!smsRecord) {
      return fail(res, 400, '验证码错误或已过期');
    }

    await db.execute('UPDATE t_sms_code SET is_used = 1 WHERE id = ?', [smsRecord.id]);

    // 检查手机号是否已被其他用户绑定
    const existUser = await db.queryOne(
      'SELECT id FROM t_user WHERE phone = ? AND id != ?',
      [phone, userId]
    );
    if (existUser) {
      return fail(res, 409, '该手机号已被其他账号绑定');
    }

    await db.execute('UPDATE t_user SET phone = ? WHERE id = ?', [phone, userId]);

    return success(res, {}, '手机号绑定成功');

  } catch (error) {
    console.error('[绑定手机号异常]', error);
    return fail(res, 500, '绑定失败，请稍后再试');
  }
}

// ============================================
// 获取用户个人信息
// ============================================
async function getProfile(req, res) {
  try {
    const user = await db.queryOne(
      'SELECT id, nickname, avatar, phone, gender, balance, points, invite_code, invite_by, created_at FROM t_user WHERE id = ?',
      [req.currentUser.userId]
    );

    if (!user) {
      return fail(res, 404, '用户不存在');
    }

    // 手机号脱敏
    user.phone = user.phone ? user.phone.substring(0, 3) + '****' + user.phone.substring(7) : '';

    // 统计待支付、进行中、待评价的订单数量
    const orderStats = await db.query(
      `SELECT
        COUNT(CASE WHEN status = 1 THEN 1 END) as pendingPay,
        COUNT(CASE WHEN status IN (3,4,5) THEN 1 END) as processing,
        COUNT(CASE WHEN status = 6 AND NOT EXISTS (SELECT 1 FROM t_evaluation WHERE t_evaluation.order_id = t_order.id AND t_evaluation.user_id = ?) THEN 1 END) as pendingReview
      FROM t_order WHERE user_id = ? AND status != 8`,
      [user.id, user.id]
    );

    user.orderStats = orderStats[0] || { pendingPay: 0, processing: 0, pendingReview: 0 };

    return success(res, { userInfo: user });

  } catch (error) {
    console.error('[获取用户信息异常]', error);
    return fail(res, 500, '获取用户信息失败');
  }
}

// ============================================
// 更新用户信息
// ============================================
async function updateProfile(req, res) {
  try {
    const { nickname, avatar, gender } = req.body;
    const updates = [];
    const values = [];

    if (nickname !== undefined) {
      updates.push('nickname = ?');
      values.push(nickname);
    }
    if (avatar !== undefined) {
      updates.push('avatar = ?');
      values.push(avatar);
    }
    if (gender !== undefined) {
      updates.push('gender = ?');
      values.push(gender);
    }

    if (updates.length === 0) {
      return fail(res, 400, '没有需要更新的信息');
    }

    values.push(req.currentUser.userId);
    await db.execute(
      `UPDATE t_user SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    return success(res, {}, '更新成功');

  } catch (error) {
    console.error('[更新用户信息异常]', error);
    return fail(res, 500, '更新失败');
  }
}

// ============================================
// 获取地址列表
// ============================================
async function getAddresses(req, res) {
  try {
    const addresses = await db.query(
      'SELECT * FROM t_user_address WHERE user_id = ? ORDER BY is_default DESC, created_at DESC',
      [req.currentUser.userId]
    );
    return success(res, { list: addresses });
  } catch (error) {
    console.error('[获取地址列表异常]', error);
    return fail(res, 500, '获取地址列表失败');
  }
}

// ============================================
// 获取单个地址
// ============================================
async function getAddress(req, res) {
  try {
    const address = await db.queryOne(
      'SELECT * FROM t_user_address WHERE id = ? AND user_id = ?',
      [req.params.id, req.currentUser.userId]
    );
    if (!address) {
      return fail(res, 404, '地址不存在');
    }
    return success(res, { address });
  } catch (error) {
    console.error('[获取地址异常]', error);
    return fail(res, 500, '获取地址失败');
  }
}

// ============================================
// 添加地址
// ============================================
async function addAddress(req, res) {
  try {
    const { contactName, contactPhone, gender, province, city, district, address, houseNumber, latitude, longitude, tag } = req.body;

    if (!contactName || !contactPhone || !address) {
      return fail(res, 400, '联系人姓名、电话和地址不能为空');
    }

    // 如果设置为默认地址，先取消该用户其他默认地址
    if (req.body.isDefault) {
      await db.execute(
        'UPDATE t_user_address SET is_default = 0 WHERE user_id = ?',
        [req.currentUser.userId]
      );
    }

    const addressId = await db.insert(
      `INSERT INTO t_user_address
      (user_id, contact_name, contact_phone, gender, province, city, district, address, house_number, latitude, longitude, tag, is_default)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.currentUser.userId,
        contactName,
        contactPhone,
        gender || 1,
        province || '',
        city || '',
        district || '',
        address,
        houseNumber || '',
        latitude || 0,
        longitude || 0,
        tag || '',
        req.body.isDefault ? 1 : 0
      ]
    );

    return success(res, { id: addressId }, '添加成功');

  } catch (error) {
    console.error('[添加地址异常]', error);
    return fail(res, 500, '添加地址失败');
  }
}

// ============================================
// 更新地址
// ============================================
async function updateAddress(req, res) {
  try {
    const id = req.params.id;
    const { contactName, contactPhone, gender, province, city, district, address, houseNumber, latitude, longitude, tag } = req.body;

    // 验证地址所有权
    const existing = await db.queryOne(
      'SELECT id FROM t_user_address WHERE id = ? AND user_id = ?',
      [id, req.currentUser.userId]
    );
    if (!existing) {
      return fail(res, 404, '地址不存在');
    }

    if (req.body.isDefault) {
      await db.execute('UPDATE t_user_address SET is_default = 0 WHERE user_id = ?', [req.currentUser.userId]);
    }

    await db.execute(
      `UPDATE t_user_address SET
        contact_name = ?, contact_phone = ?, gender = ?, province = ?, city = ?,
        district = ?, address = ?, house_number = ?, latitude = ?, longitude = ?, tag = ?, is_default = ?
      WHERE id = ?`,
      [
        contactName || '',
        contactPhone || '',
        gender || 1,
        province || '',
        city || '',
        district || '',
        address || '',
        houseNumber || '',
        latitude || 0,
        longitude || 0,
        tag || '',
        req.body.isDefault ? 1 : 0,
        id
      ]
    );

    return success(res, {}, '更新成功');

  } catch (error) {
    console.error('[更新地址异常]', error);
    return fail(res, 500, '更新地址失败');
  }
}

// ============================================
// 删除地址
// ============================================
async function deleteAddress(req, res) {
  try {
    const result = await db.execute(
      'DELETE FROM t_user_address WHERE id = ? AND user_id = ?',
      [req.params.id, req.currentUser.userId]
    );

    if (result === 0) {
      return fail(res, 404, '地址不存在');
    }

    return success(res, {}, '删除成功');

  } catch (error) {
    console.error('[删除地址异常]', error);
    return fail(res, 500, '删除地址失败');
  }
}

// ============================================
// 设置默认地址
// ============================================
async function setDefaultAddress(req, res) {
  try {
    // 先取消所有默认
    await db.execute('UPDATE t_user_address SET is_default = 0 WHERE user_id = ?', [req.currentUser.userId]);
    // 设置新的默认
    await db.execute(
      'UPDATE t_user_address SET is_default = 1 WHERE id = ? AND user_id = ?',
      [req.params.id, req.currentUser.userId]
    );
    return success(res, {}, '设置成功');
  } catch (error) {
    console.error('[设置默认地址异常]', error);
    return fail(res, 500, '设置失败');
  }
}

// ============================================
// 获取首页数据
// 返回轮播图、商家分类、推荐商家列表
// ============================================
async function getHomeData(req, res) {
  try {
    // 并行查询首页各类数据
    const [carousels, categories, merchants] = await Promise.all([
      // 轮播图（启用状态的，按排序值排列）
      db.query('SELECT * FROM t_carousel WHERE status = 1 ORDER BY sort ASC LIMIT 10'),
      // 商家分类
      db.query('SELECT * FROM t_merchant_category WHERE status = 1 ORDER BY sort ASC'),
      // 推荐商家（审核通过的，按评分和销量排序）
      db.query(
        `SELECT id, name, logo, cover, description, monthly_sales, rating,
        delivery_fee, min_order_amount, delivery_radius, latitude, longitude
        FROM t_merchant WHERE status = 1 ORDER BY rating DESC, monthly_sales DESC LIMIT 20`
      )
    ]);

    // 如果有经纬度参数，计算商家距离并排序
    const { latitude, longitude } = req.query;
    if (latitude && longitude && merchants.length > 0) {
      merchants.forEach(m => {
        m.distance = calcDistance(
          parseFloat(latitude), parseFloat(longitude),
          parseFloat(m.latitude), parseFloat(m.longitude)
        );
      });
      merchants.sort((a, b) => a.distance - b.distance);
    }

    // 获取新用户首单立减活动信息
    const newUserDiscount = await getConfigValue('new_user_discount', '5.00');

    return success(res, {
      carousels,
      categories,
      merchants,
      newUserDiscount: parseFloat(newUserDiscount)
    });

  } catch (error) {
    console.error('[获取首页数据异常]', error);
    return fail(res, 500, '获取首页数据失败');
  }
}

// ============================================
// 获取附近商家列表（分页）
// ============================================
async function getNearbyMerchants(req, res) {
  try {
    const { latitude, longitude, categoryId, sortType, page: pageNum = 1, pageSize: ps = 10 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    let whereClause = 'WHERE m.status = 1';
    let params = [];

    if (categoryId) {
      whereClause += ' AND m.category_id = ?';
      params.push(categoryId);
    }

    let orderClause = 'ORDER BY m.rating DESC, m.monthly_sales DESC';
    if (sortType === 'distance' && latitude && longitude) {
      orderClause = '';  // 距离排序在后面进行
    } else if (sortType === 'sales') {
      orderClause = 'ORDER BY m.monthly_sales DESC';
    } else if (sortType === 'rating') {
      orderClause = 'ORDER BY m.rating DESC';
    }

    const countSql = `SELECT COUNT(*) as total FROM t_merchant m ${whereClause}`;
    const totalResult = await db.queryOne(countSql, params);
    const total = totalResult.total;

    const sql = `SELECT m.id, m.name, m.logo, m.cover, m.description, m.monthly_sales, m.rating,
      m.delivery_fee, m.min_order_amount, m.delivery_radius, m.latitude, m.longitude, m.category_id
      FROM t_merchant m ${whereClause} ${orderClause} LIMIT ? OFFSET ?`;

    params.push(pageSize, offset);
    const merchants = await db.query(sql, params);

    // 计算距离
    if (latitude && longitude && merchants.length > 0) {
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);
      merchants.forEach(m => {
        m.distance = calcDistance(lat, lng, parseFloat(m.latitude), parseFloat(m.longitude));
      });
      if (sortType === 'distance') {
        merchants.sort((a, b) => a.distance - b.distance);
      }
    }

    return page(res, merchants, total, parseInt(pageNum), pageSize);

  } catch (error) {
    console.error('[获取附近商家异常]', error);
    return fail(res, 500, '获取商家列表失败');
  }
}

// ============================================
// 搜索商家和商品
// ============================================
async function search(req, res) {
  try {
    const { keyword, latitude, longitude } = req.query;

    if (!keyword) {
      return fail(res, 400, '请输入搜索关键词');
    }

    const searchTerm = '%' + keyword + '%';

    // 并行搜索商家和商品
    const [merchants, goods] = await Promise.all([
      db.query(
        `SELECT id, name, logo, description, monthly_sales, rating, delivery_fee,
        min_order_amount, latitude, longitude
        FROM t_merchant WHERE status = 1 AND name LIKE ? LIMIT 20`,
        [searchTerm]
      ),
      db.query(
        `SELECT g.id, g.name, g.image, g.price, g.monthly_sales, g.merchant_id, m.name as merchant_name
        FROM t_goods g
        INNER JOIN t_merchant m ON g.merchant_id = m.id AND m.status = 1
        WHERE g.status = 1 AND g.name LIKE ? LIMIT 20`,
        [searchTerm]
      )
    ]);

    if (latitude && longitude && merchants.length > 0) {
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);
      merchants.forEach(m => {
        m.distance = calcDistance(lat, lng, parseFloat(m.latitude), parseFloat(m.longitude));
      });
    }

    return success(res, { merchants, goods });

  } catch (error) {
    console.error('[搜索异常]', error);
    return fail(res, 500, '搜索失败');
  }
}

// ============================================
// 获取商家详情
// ============================================
async function getMerchantDetail(req, res) {
  try {
    const merchantId = req.params.id;

    const merchant = await db.queryOne(
      `SELECT id, name, logo, cover, description, announcement, category_id,
      province, city, district, address, latitude, longitude,
      business_hours_start, business_hours_end, delivery_radius, delivery_fee,
      min_order_amount, packing_fee, monthly_sales, rating, status
      FROM t_merchant WHERE id = ? AND status = 1`,
      [merchantId]
    );

    if (!merchant) {
      return fail(res, 404, '商家不存在或已下线');
    }

    // 获取当前有效活动
    const activities = await db.query(
      `SELECT * FROM t_activity WHERE (merchant_id = ? OR merchant_id = 0)
      AND status = 1 AND start_time <= NOW() AND end_time >= NOW()`,
      [merchantId]
    );

    merchant.activities = activities;

    return success(res, { merchant });

  } catch (error) {
    console.error('[获取商家详情异常]', error);
    return fail(res, 500, '获取商家详情失败');
  }
}

// ============================================
// 获取商家商品列表（按分类分组）
// ============================================
async function getMerchantGoods(req, res) {
  try {
    const merchantId = req.params.id;

    // 验证商家存在且营业
    const merchant = await db.queryOne(
      'SELECT id, status FROM t_merchant WHERE id = ?',
      [merchantId]
    );
    if (!merchant || merchant.status !== 1) {
      return fail(res, 404, '商家不存在或已下线');
    }

    // 获取商品分类
    const categories = await db.query(
      'SELECT * FROM t_goods_category WHERE merchant_id = ? ORDER BY sort ASC',
      [merchantId]
    );

    // 获取所有上架商品
    const allGoods = await db.query(
      'SELECT * FROM t_goods WHERE merchant_id = ? AND status = 1 ORDER BY sort ASC',
      [merchantId]
    );

    // 按分类分组
    const categoryGoods = categories.map(cat => ({
      categoryId: cat.id,
      categoryName: cat.name,
      goodsList: allGoods.filter(g => g.category_id === cat.id)
    }));

    // 未分类的商品单独分组
    const uncategorized = allGoods.filter(g => !g.category_id);
    if (uncategorized.length > 0) {
      categoryGoods.push({
        categoryId: 0,
        categoryName: '其他',
        goodsList: uncategorized
      });
    }

    return success(res, { categoryGoods });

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
      `SELECT g.*, m.name as merchant_name
      FROM t_goods g
      INNER JOIN t_merchant m ON g.merchant_id = m.id
      WHERE g.id = ? AND g.status = 1 AND m.status = 1`,
      [req.params.id]
    );

    if (!goods) {
      return fail(res, 404, '商品不存在或已下架');
    }

    // 解析规格JSON
    if (goods.specs) {
      try {
        goods.specs = JSON.parse(goods.specs);
      } catch (e) {
        goods.specs = [];
      }
    } else {
      goods.specs = [];
    }

    return success(res, { goods });

  } catch (error) {
    console.error('[获取商品详情异常]', error);
    return fail(res, 500, '获取商品详情失败');
  }
}

// ============================================
// 获取可用优惠券列表（用户可以领取的）
// ============================================
async function getAvailableCoupons(req, res) {
  try {
    const userId = req.currentUser.userId;

    const coupons = await db.query(
      `SELECT * FROM t_coupon_template
      WHERE status = 1
      AND received_count < total_count
      ORDER BY created_at DESC`
    );

    // 检查用户是否已领取过
    for (let coupon of coupons) {
      const userCount = await db.queryOne(
        'SELECT COUNT(*) as count FROM t_user_coupon WHERE user_id = ? AND template_id = ?',
        [userId, coupon.id]
      );
      coupon.userReceivedCount = userCount.count;
      coupon.canReceive = userCount.count < coupon.per_user_limit;
    }

    return success(res, { list: coupons });

  } catch (error) {
    console.error('[获取可用优惠券异常]', error);
    return fail(res, 500, '获取优惠券失败');
  }
}

// ============================================
// 获取我的优惠券
// ============================================
async function getMyCoupons(req, res) {
  try {
    const { status } = req.query;  // 0未使用 1已使用 2已过期
    let whereClause = 'WHERE user_id = ?';
    let params = [req.currentUser.userId];

    if (status !== undefined) {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    const coupons = await db.query(
      `SELECT * FROM t_user_coupon ${whereClause} ORDER BY created_at DESC`,
      params
    );

    return success(res, { list: coupons });

  } catch (error) {
    console.error('[获取我的优惠券异常]', error);
    return fail(res, 500, '获取我的优惠券失败');
  }
}

// ============================================
// 领取优惠券
// ============================================
async function receiveCoupon(req, res) {
  try {
    const { templateId } = req.body;
    const userId = req.currentUser.userId;

    if (!templateId) {
      return fail(res, 400, '优惠券ID不能为空');
    }

    // 验证优惠券模板是否存在
    const template = await db.queryOne(
      'SELECT * FROM t_coupon_template WHERE id = ? AND status = 1',
      [templateId]
    );

    if (!template) {
      return fail(res, 404, '该优惠券不存在或已下架');
    }

    // 检查库存
    if (template.received_count >= template.total_count) {
      return fail(res, 400, '该优惠券已被领完');
    }

    // 检查用户领取数量
    const userCount = await db.queryOne(
      'SELECT COUNT(*) as count FROM t_user_coupon WHERE user_id = ? AND template_id = ?',
      [userId, templateId]
    );
    if (userCount.count >= template.per_user_limit) {
      return fail(res, 400, '您已达到该优惠券的领取上限');
    }

    // 领取优惠券（使用事务保证数据一致性）
    const connection = await db.beginTransaction();
    try {
      // 插入用户优惠券
      await db.queryInTransaction(connection,
        `INSERT INTO t_user_coupon (user_id, template_id, name, type, condition_amount, discount_amount, expire_time)
        VALUES (?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))`,
        [userId, template.id, template.name, template.type, template.condition_amount, template.discount_amount, template.valid_days]
      );

      // 更新模板领取数量
      await db.queryInTransaction(connection,
        'UPDATE t_coupon_template SET received_count = received_count + 1 WHERE id = ? AND received_count < total_count',
        [templateId]
      );

      await db.commit(connection);
      return success(res, {}, '领取成功');
    } catch (error) {
      await db.rollback(connection);
      throw error;
    }

  } catch (error) {
    console.error('[领取优惠券异常]', error);
    return fail(res, 500, '领取失败，请稍后再试');
  }
}

// ============================================
// 提交评价
// ============================================
async function submitEvaluation(req, res) {
  try {
    const { orderId, goodsRating, deliveryRating, content, images, isAnonymous } = req.body;
    const userId = req.currentUser.userId;

    if (!orderId) {
      return fail(res, 400, '订单ID不能为空');
    }

    // 验证订单是否存在且属于当前用户
    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND user_id = ? AND status = 6',
      [orderId, userId]
    );

    if (!order) {
      return fail(res, 400, '订单不存在或无法评价（仅已完成订单可评价）');
    }

    // 检查是否已评价
    const existEval = await db.queryOne(
      'SELECT id FROM t_evaluation WHERE order_id = ? AND user_id = ?',
      [orderId, userId]
    );
    if (existEval) {
      return fail(res, 400, '该订单已评价，请勿重复评价');
    }

    const evalId = await db.insert(
      `INSERT INTO t_evaluation (order_id, user_id, merchant_id, rider_id, goods_rating, delivery_rating, content, images, is_anonymous)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [orderId, userId, order.merchant_id, order.rider_id, goodsRating || 5, deliveryRating || 5, content || '', JSON.stringify(images || []), isAnonymous ? 1 : 0]
    );

    // 更新商家评分（计算平均分）
    const merchantAvg = await db.queryOne(
      'SELECT AVG(goods_rating) as avgRating FROM t_evaluation WHERE merchant_id = ?',
      [order.merchant_id]
    );
    await db.execute(
      'UPDATE t_merchant SET rating = ? WHERE id = ?',
      [Math.round(merchantAvg.avgRating * 10) / 10, order.merchant_id]
    );

    // 更新骑手评分（如果有骑手）
    if (order.rider_id > 0) {
      const riderAvg = await db.queryOne(
        'SELECT AVG(delivery_rating) as avgRating FROM t_evaluation WHERE rider_id = ?',
        [order.rider_id]
      );
      await db.execute(
        'UPDATE t_rider SET rating = ? WHERE id = ?',
        [Math.round(riderAvg.avgRating * 10) / 10, order.rider_id]
      );
    }

    return success(res, { id: evalId }, '评价成功');

  } catch (error) {
    console.error('[提交评价异常]', error);
    return fail(res, 500, '评价失败');
  }
}

// ============================================
// 获取商家评价列表
// ============================================
async function getMerchantEvaluations(req, res) {
  try {
    const { merchantId } = req.params;
    const { page: pageNum = 1, pageSize: ps = 10 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    const totalResult = await db.queryOne(
      'SELECT COUNT(*) as total FROM t_evaluation WHERE merchant_id = ?',
      [merchantId]
    );

    const evaluations = await db.query(
      `SELECT e.*, u.nickname, u.avatar
      FROM t_evaluation e
      LEFT JOIN t_user u ON e.user_id = u.id
      WHERE e.merchant_id = ?
      ORDER BY e.created_at DESC
      LIMIT ? OFFSET ?`,
      [merchantId, pageSize, offset]
    );

    // 处理匿名评价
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
    console.error('[获取商家评价异常]', error);
    return fail(res, 500, '获取评价列表失败');
  }
}

// ============================================
// 获取邀请信息
// ============================================
async function getInviteInfo(req, res) {
  try {
    const user = await db.queryOne(
      'SELECT invite_code, invite_by FROM t_user WHERE id = ?',
      [req.currentUser.userId]
    );

    // 统计邀请人数
    const inviteCount = await db.queryOne(
      'SELECT COUNT(*) as count FROM t_user WHERE invite_by = ?',
      [req.currentUser.userId]
    );

    return success(res, {
      inviteCode: user.invite_code,
      inviteCount: inviteCount.count
    });

  } catch (error) {
    console.error('[获取邀请信息异常]', error);
    return fail(res, 500, '获取邀请信息失败');
  }
}

module.exports = {
  wechatLogin,
  phoneLogin,
  sendCode,
  bindPhone,
  getProfile,
  updateProfile,
  getAddresses,
  getAddress,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  getHomeData,
  getNearbyMerchants,
  search,
  getMerchantDetail,
  getMerchantGoods,
  getGoodsDetail,
  getAvailableCoupons,
  getMyCoupons,
  receiveCoupon,
  submitEvaluation,
  getMerchantEvaluations,
  getInviteInfo
};
