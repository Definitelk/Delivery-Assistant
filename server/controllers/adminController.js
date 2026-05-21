// ============================================
// 管理后台控制器
// 处理Web后台管理系统的所有业务逻辑
// ============================================
const bcrypt = require('bcryptjs');
const config = require('../config');
const db = require('../config/database');
const { success, fail, page } = require('../utils/response');

// ============================================
// 管理后台登录
// ============================================
async function login(req, res) {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return fail(res, 400, '用户名和密码不能为空');
    }

    // 查找管理员
    const admin = await db.queryOne(
      'SELECT * FROM t_admin WHERE username = ?',
      [username]
    );

    if (!admin) {
      return fail(res, 401, '用户名或密码错误');
    }

    if (admin.status !== 1) {
      return fail(res, 403, '账号已被禁用');
    }

    // 验证密码
    const isValid = await bcrypt.compare(password, admin.password);
    if (!isValid) {
      return fail(res, 401, '用户名或密码错误');
    }

    // 设置Session
    req.session.adminId = admin.id;

    // 更新登录信息
    const ip = req.ip || req.connection.remoteAddress;
    await db.execute(
      'UPDATE t_admin SET last_login_time = NOW(), last_login_ip = ? WHERE id = ?',
      [ip, admin.id]
    );

    return success(res, {
      id: admin.id,
      username: admin.username,
      nickname: admin.nickname,
      role: admin.role
    }, '登录成功');

  } catch (error) {
    console.error('[管理后台登录异常]', error);
    return fail(res, 500, '登录失败');
  }
}

// ============================================
// 获取当前管理员信息
// ============================================
async function getCurrentAdmin(req, res) {
  return success(res, {
    id: req.currentAdmin.id,
    username: req.currentAdmin.username,
    nickname: req.currentAdmin.nickname,
    role: req.currentAdmin.role
  });
}

// ============================================
// 修改密码
// ============================================
async function changePassword(req, res) {
  try {
    const { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return fail(res, 400, '旧密码和新密码不能为空');
    }

    if (newPassword.length < 6) {
      return fail(res, 400, '新密码长度不能小于6位');
    }

    const admin = await db.queryOne(
      'SELECT * FROM t_admin WHERE id = ?',
      [req.currentAdmin.id]
    );

    const isValid = await bcrypt.compare(oldPassword, admin.password);
    if (!isValid) {
      return fail(res, 400, '旧密码错误');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await db.execute(
      'UPDATE t_admin SET password = ? WHERE id = ?',
      [hashedPassword, req.currentAdmin.id]
    );

    return success(res, {}, '密码修改成功');
  } catch (error) {
    console.error('[修改密码异常]', error);
    return fail(res, 500, '修改密码失败');
  }
}

// ============================================
// 退出登录
// ============================================
async function logout(req, res) {
  req.session.destroy();
  return success(res, {}, '已退出登录');
}

// ============================================
// 获取平台数据概览（仪表盘）
// ============================================
async function getDashboard(req, res) {
  try {
    // 并行查询各项统计数据
    const [
      userCount,
      merchantCount,
      riderCount,
      orderStats,
      todayStats,
      withdrawPending
    ] = await Promise.all([
      db.queryOne('SELECT COUNT(*) as count FROM t_user'),
      db.queryOne('SELECT COUNT(*) as count FROM t_merchant WHERE status = 1'),
      db.queryOne('SELECT COUNT(*) as count FROM t_rider WHERE status = 1'),
      db.queryOne(
        `SELECT
          COUNT(*) as totalOrders,
          COALESCE(SUM(CASE WHEN status = 6 THEN pay_amount ELSE 0 END), 0) as totalRevenue
        FROM t_order WHERE status != 99`
      ),
      db.queryOne(
        `SELECT
          COUNT(*) as todayOrders,
          COALESCE(SUM(CASE WHEN status = 6 THEN pay_amount ELSE 0 END), 0) as todayRevenue
        FROM t_order WHERE DATE(created_at) = CURDATE() AND status != 99`
      ),
      db.queryOne('SELECT COUNT(*) as count FROM t_withdraw WHERE status = 0')
    ]);

    return success(res, {
      userCount: userCount.count,
      merchantCount: merchantCount.count,
      riderCount: riderCount.count,
      totalOrders: orderStats.totalOrders,
      totalRevenue: orderStats.totalRevenue,
      todayOrders: todayStats.todayOrders,
      todayRevenue: todayStats.todayRevenue,
      withdrawPending: withdrawPending.count
    });

  } catch (error) {
    console.error('[获取仪表盘数据异常]', error);
    return fail(res, 500, '获取数据失败');
  }
}

// ============================================
// 获取用户列表
// ============================================
async function getUsers(req, res) {
  try {
    const { keyword, status, page: pageNum = 1, pageSize: ps = 20 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    let whereClause = 'WHERE 1=1';
    let params = [];

    if (keyword) {
      whereClause += ' AND (nickname LIKE ? OR phone LIKE ?)';
      params.push('%' + keyword + '%', '%' + keyword + '%');
    }
    if (status !== undefined && status !== '') {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    const totalResult = await db.queryOne(
      `SELECT COUNT(*) as total FROM t_user ${whereClause}`,
      params
    );

    const users = await db.query(
      `SELECT id, nickname, avatar, phone, gender, status, balance, points, invite_by, created_at, last_login_time
      FROM t_user ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    // 手机号脱敏
    users.forEach(u => {
      u.phone = u.phone ? u.phone.substring(0, 3) + '****' + u.phone.substring(7) : '';
    });

    return page(res, users, totalResult.total, parseInt(pageNum), pageSize);
  } catch (error) {
    console.error('[获取用户列表异常]', error);
    return fail(res, 500, '获取用户列表失败');
  }
}

// ============================================
// 获取用户详情
// ============================================
async function getUserDetail(req, res) {
  try {
    const user = await db.queryOne(
      'SELECT id, nickname, avatar, phone, gender, status, balance, points, invite_code, invite_by, created_at, last_login_time FROM t_user WHERE id = ?',
      [req.params.id]
    );

    if (!user) {
      return fail(res, 404, '用户不存在');
    }

    // 获取用户订单统计
    const orderCount = await db.queryOne(
      'SELECT COUNT(*) as count FROM t_order WHERE user_id = ?',
      [user.id]
    );

    user.orderCount = orderCount.count;

    return success(res, { user });
  } catch (error) {
    console.error('[获取用户详情异常]', error);
    return fail(res, 500, '获取用户详情失败');
  }
}

// ============================================
// 禁用/启用用户
// ============================================
async function updateUserStatus(req, res) {
  try {
    const { status } = req.body;
    await db.execute(
      'UPDATE t_user SET status = ? WHERE id = ?',
      [status ? 1 : 0, req.params.id]
    );
    return success(res, {}, status ? '用户已启用' : '用户已禁用');
  } catch (error) {
    console.error('[更新用户状态异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 获取商家列表
// ============================================
async function getMerchants(req, res) {
  try {
    const { keyword, status, page: pageNum = 1, pageSize: ps = 20 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    let whereClause = 'WHERE 1=1';
    let params = [];

    if (keyword) {
      whereClause += ' AND (name LIKE ? OR phone LIKE ?)';
      params.push('%' + keyword + '%', '%' + keyword + '%');
    }
    if (status !== undefined && status !== '') {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    const totalResult = await db.queryOne(
      `SELECT COUNT(*) as total FROM t_merchant ${whereClause}`,
      params
    );

    const merchants = await db.query(
      `SELECT m.*, mc.name as category_name
      FROM t_merchant m
      LEFT JOIN t_merchant_category mc ON m.category_id = mc.id
      ${whereClause}
      ORDER BY m.created_at DESC
      LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    return page(res, merchants, totalResult.total, parseInt(pageNum), pageSize);
  } catch (error) {
    console.error('[获取商家列表异常]', error);
    return fail(res, 500, '获取商家列表失败');
  }
}

// ============================================
// 获取商家详情
// ============================================
async function getMerchantDetail(req, res) {
  try {
    const merchant = await db.queryOne(
      `SELECT m.*, mc.name as category_name
      FROM t_merchant m
      LEFT JOIN t_merchant_category mc ON m.category_id = mc.id
      WHERE m.id = ?`,
      [req.params.id]
    );

    if (!merchant) {
      return fail(res, 404, '商家不存在');
    }

    // 获取订单统计
    const orderStats = await db.queryOne(
      `SELECT COUNT(*) as totalOrders, COALESCE(SUM(CASE WHEN status = 6 THEN pay_amount ELSE 0 END), 0) as totalRevenue
      FROM t_order WHERE merchant_id = ? AND status != 99`,
      [merchant.id]
    );

    // 获取商品数量
    const goodsCount = await db.queryOne(
      'SELECT COUNT(*) as count FROM t_goods WHERE merchant_id = ?',
      [merchant.id]
    );

    return success(res, {
      merchant,
      orderStats,
      goodsCount: goodsCount.count
    });
  } catch (error) {
    console.error('[获取商家详情异常]', error);
    return fail(res, 500, '获取商家详情失败');
  }
}

// ============================================
// 审核商家
// ============================================
async function auditMerchant(req, res) {
  try {
    const { status, remark } = req.body;
    // status: 1=通过 2=拒绝
    if (status !== 1 && status !== 2) {
      return fail(res, 400, '审核状态不正确');
    }

    await db.execute(
      'UPDATE t_merchant SET status = ?, audit_remark = ? WHERE id = ?',
      [status, remark || '', req.params.id]
    );

    return success(res, {}, status === 1 ? '审核通过' : '已拒绝');
  } catch (error) {
    console.error('[审核商家异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 设置商家佣金比例
// ============================================
async function setMerchantCommission(req, res) {
  try {
    const { commissionRate } = req.body;
    await db.execute(
      'UPDATE t_merchant SET commission_rate = ? WHERE id = ?',
      [commissionRate, req.params.id]
    );
    return success(res, {}, '佣金设置成功');
  } catch (error) {
    console.error('[设置佣金异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 更新商家状态（上线/下线）
// ============================================
async function updateMerchantStatus(req, res) {
  try {
    const { status } = req.body;
    await db.execute(
      'UPDATE t_merchant SET status = ? WHERE id = ?',
      [status, req.params.id]
    );
    return success(res, {}, '状态已更新');
  } catch (error) {
    console.error('[更新商家状态异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 获取骑手列表
// ============================================
async function getRiders(req, res) {
  try {
    const { keyword, status, page: pageNum = 1, pageSize: ps = 20 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    let whereClause = 'WHERE 1=1';
    let params = [];

    if (keyword) {
      whereClause += ' AND (real_name LIKE ? OR phone LIKE ?)';
      params.push('%' + keyword + '%', '%' + keyword + '%');
    }
    if (status !== undefined && status !== '') {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    const totalResult = await db.queryOne(
      `SELECT COUNT(*) as total FROM t_rider ${whereClause}`,
      params
    );

    const riders = await db.query(
      `SELECT * FROM t_rider ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    riders.forEach(r => {
      r.phone = r.phone ? r.phone.substring(0, 3) + '****' + r.phone.substring(7) : '';
      r.id_card = r.id_card ? r.id_card.substring(0, 4) + '**********' + r.id_card.substring(14) : '';
    });

    return page(res, riders, totalResult.total, parseInt(pageNum), pageSize);
  } catch (error) {
    console.error('[获取骑手列表异常]', error);
    return fail(res, 500, '获取骑手列表失败');
  }
}

// ============================================
// 获取骑手详情
// ============================================
async function getRiderDetail(req, res) {
  try {
    const rider = await db.queryOne('SELECT * FROM t_rider WHERE id = ?', [req.params.id]);
    if (!rider) {
      return fail(res, 404, '骑手不存在');
    }

    const orderCount = await db.queryOne(
      'SELECT COUNT(*) as count FROM t_order WHERE rider_id = ? AND status = 6',
      [rider.id]
    );

    rider.completedOrders = orderCount.count;

    return success(res, { rider });
  } catch (error) {
    console.error('[获取骑手详情异常]', error);
    return fail(res, 500, '获取详情失败');
  }
}

// ============================================
// 审核骑手
// ============================================
async function auditRider(req, res) {
  try {
    const { status, remark } = req.body;
    await db.execute(
      'UPDATE t_rider SET status = ?, audit_remark = ? WHERE id = ?',
      [status, remark || '', req.params.id]
    );
    return success(res, {}, status === 1 ? '审核通过' : '已拒绝');
  } catch (error) {
    console.error('[审核骑手异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 更新骑手状态
// ============================================
async function updateRiderStatus(req, res) {
  try {
    const { status } = req.body;
    await db.execute(
      'UPDATE t_rider SET status = ? WHERE id = ?',
      [status, req.params.id]
    );
    return success(res, {}, '状态已更新');
  } catch (error) {
    console.error('[更新骑手状态异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 获取订单列表
// ============================================
async function getOrders(req, res) {
  try {
    const { keyword, status, page: pageNum = 1, pageSize: ps = 20, startDate, endDate } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    let whereClause = 'WHERE o.status != 99';
    let params = [];

    if (keyword) {
      whereClause += ' AND (o.order_no LIKE ? OR m.name LIKE ? OR u.nickname LIKE ?)';
      params.push('%' + keyword + '%', '%' + keyword + '%', '%' + keyword + '%');
    }
    if (status !== undefined && status !== '') {
      whereClause += ' AND o.status = ?';
      params.push(status);
    }
    if (startDate) {
      whereClause += ' AND o.created_at >= ?';
      params.push(startDate);
    }
    if (endDate) {
      whereClause += ' AND o.created_at <= ?';
      params.push(endDate + ' 23:59:59');
    }

    const totalResult = await db.queryOne(
      `SELECT COUNT(*) as total FROM t_order o
      LEFT JOIN t_merchant m ON o.merchant_id = m.id
      LEFT JOIN t_user u ON o.user_id = u.id
      ${whereClause}`,
      params
    );

    const orders = await db.query(
      `SELECT o.*, m.name as merchant_name, u.nickname as user_nickname, u.phone as user_phone,
      r.real_name as rider_name, r.phone as rider_phone
      FROM t_order o
      LEFT JOIN t_merchant m ON o.merchant_id = m.id
      LEFT JOIN t_user u ON o.user_id = u.id
      LEFT JOIN t_rider r ON o.rider_id = r.id
      ${whereClause}
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    return page(res, orders, totalResult.total, parseInt(pageNum), pageSize);
  } catch (error) {
    console.error('[获取订单列表异常]', error);
    return fail(res, 500, '获取订单列表失败');
  }
}

// ============================================
// 获取订单详情
// ============================================
async function getOrderDetail(req, res) {
  try {
    const order = await db.queryOne(
      `SELECT o.*, m.name as merchant_name, u.nickname as user_nickname,
      r.real_name as rider_name
      FROM t_order o
      LEFT JOIN t_merchant m ON o.merchant_id = m.id
      LEFT JOIN t_user u ON o.user_id = u.id
      LEFT JOIN t_rider r ON o.rider_id = r.id
      WHERE o.id = ?`,
      [req.params.id]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    const items = await db.query('SELECT * FROM t_order_item WHERE order_id = ?', [req.params.id]);
    const logs = await db.query('SELECT * FROM t_order_log WHERE order_id = ? ORDER BY created_at ASC', [req.params.id]);

    return success(res, { order, items, logs });
  } catch (error) {
    console.error('[获取订单详情异常]', error);
    return fail(res, 500, '获取订单详情失败');
  }
}

// ============================================
// 处理异常订单（管理员手动退款等）
// ============================================
async function handleOrder(req, res) {
  try {
    const { action, remark } = req.body;
    const orderId = req.params.id;

    const order = await db.queryOne('SELECT * FROM t_order WHERE id = ?', [orderId]);
    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    if (action === 'refund') {
      // 强制退款
      await db.execute(
        'UPDATE t_order SET status = 8, refund_reason = ? WHERE id = ?',
        [remark || '平台客服操作退款', orderId]
      );

      // 恢复库存
      const items = await db.query('SELECT * FROM t_order_item WHERE order_id = ?', [orderId]);
      for (const item of items) {
        await db.execute(
          'UPDATE t_goods SET stock = stock + ? WHERE id = ?',
          [item.quantity, item.goods_id]
        );
      }

      // 恢复优惠券
      if (order.coupon_id > 0 && order.pay_status === 1) {
        await db.execute(
          'UPDATE t_user_coupon SET status = 0, used_at = NULL, used_order_id = 0 WHERE id = ?',
          [order.coupon_id]
        );
      }

      await db.insert(
        'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
        [orderId, 'system', req.currentAdmin.id, '平台退款', '管理员操作退款：' + (remark || '无备注')]
      );
    }

    return success(res, {}, '处理成功');
  } catch (error) {
    console.error('[处理订单异常]', error);
    return fail(res, 500, '处理失败');
  }
}

// ============================================
// 获取提现申请列表
// ============================================
async function getWithdraws(req, res) {
  try {
    const { status, page: pageNum = 1, pageSize: ps = 20 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    let whereClause = 'WHERE 1=1';
    let params = [];

    if (status !== undefined && status !== '') {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    const totalResult = await db.queryOne(
      `SELECT COUNT(*) as total FROM t_withdraw ${whereClause}`,
      params
    );

    const withdraws = await db.query(
      `SELECT * FROM t_withdraw ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    return page(res, withdraws, totalResult.total, parseInt(pageNum), pageSize);
  } catch (error) {
    console.error('[获取提现列表异常]', error);
    return fail(res, 500, '获取列表失败');
  }
}

// ============================================
// 审核提现申请
// ============================================
async function auditWithdraw(req, res) {
  try {
    const { status, remark } = req.body;
    // status: 1=通过 2=拒绝 3=已打款
    const withdrawId = req.params.id;

    const withdraw = await db.queryOne(
      'SELECT * FROM t_withdraw WHERE id = ?',
      [withdrawId]
    );
    if (!withdraw) {
      return fail(res, 404, '提现申请不存在');
    }

    if (status === 2) {
      // 拒绝提现，不扣款
      await db.execute(
        'UPDATE t_withdraw SET status = 2, audit_remark = ?, audit_time = NOW() WHERE id = ?',
        [remark || '', withdrawId]
      );
    } else if (status === 3) {
      // 已打款，从余额中扣除
      await db.execute(
        'UPDATE t_withdraw SET status = 3, audit_remark = ?, audit_time = NOW() WHERE id = ?',
        [remark || '', withdrawId]
      );

      // 扣减用户余额
      if (withdraw.user_type === 'rider') {
        await db.execute(
          'UPDATE t_rider SET balance = balance - ? WHERE id = ?',
          [withdraw.amount, withdraw.user_id]
        );
      }
    } else {
      // 审核通过（状态1）
      await db.execute(
        'UPDATE t_withdraw SET status = 1, audit_remark = ?, audit_time = NOW() WHERE id = ?',
        [remark || '', withdrawId]
      );
    }

    return success(res, {}, '审核完成');
  } catch (error) {
    console.error('[审核提现异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 获取优惠券模板列表
// ============================================
async function getCouponTemplates(req, res) {
  try {
    const coupons = await db.query('SELECT * FROM t_coupon_template ORDER BY created_at DESC');
    return success(res, { list: coupons });
  } catch (error) {
    console.error('[获取优惠券异常]', error);
    return fail(res, 500, '获取优惠券列表失败');
  }
}

// ============================================
// 创建优惠券模板
// ============================================
async function createCouponTemplate(req, res) {
  try {
    const { name, type, conditionAmount, discountAmount, totalCount, perUserLimit, validDays } = req.body;

    if (!name || !totalCount) {
      return fail(res, 400, '优惠券名称和发行总量不能为空');
    }

    await db.insert(
      `INSERT INTO t_coupon_template (name, type, condition_amount, discount_amount, total_count, per_user_limit, valid_days)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, type || 1, conditionAmount || 0, discountAmount || 0, totalCount, perUserLimit || 1, validDays || 7]
    );

    return success(res, {}, '创建成功');
  } catch (error) {
    console.error('[创建优惠券异常]', error);
    return fail(res, 500, '创建失败');
  }
}

// ============================================
// 更新优惠券模板状态
// ============================================
async function updateCouponTemplate(req, res) {
  try {
    const { status } = req.body;
    await db.execute(
      'UPDATE t_coupon_template SET status = ? WHERE id = ?',
      [status ? 1 : 0, req.params.id]
    );
    return success(res, {}, '更新成功');
  } catch (error) {
    console.error('[更新优惠券异常]', error);
    return fail(res, 500, '更新失败');
  }
}

// ============================================
// 获取活动列表
// ============================================
async function getActivities(req, res) {
  try {
    const activities = await db.query(
      `SELECT a.*, m.name as merchant_name
      FROM t_activity a
      LEFT JOIN t_merchant m ON a.merchant_id = m.id
      ORDER BY a.created_at DESC`
    );
    return success(res, { list: activities });
  } catch (error) {
    console.error('[获取活动列表异常]', error);
    return fail(res, 500, '获取活动列表失败');
  }
}

// ============================================
// 创建活动
// ============================================
async function createActivity(req, res) {
  try {
    const { merchantId, name, type, conditionAmount, discountAmount, startTime, endTime } = req.body;

    if (!name || !startTime || !endTime) {
      return fail(res, 400, '活动名称和时间不能为空');
    }

    await db.insert(
      `INSERT INTO t_activity (merchant_id, name, type, condition_amount, discount_amount, start_time, end_time)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [merchantId || 0, name, type || 1, conditionAmount || 0, discountAmount || 0, startTime, endTime]
    );

    return success(res, {}, '创建成功');
  } catch (error) {
    console.error('[创建活动异常]', error);
    return fail(res, 500, '创建失败');
  }
}

// ============================================
// 更新活动状态
// ============================================
async function updateActivity(req, res) {
  try {
    const { status } = req.body;
    await db.execute(
      'UPDATE t_activity SET status = ? WHERE id = ?',
      [status ? 1 : 0, req.params.id]
    );
    return success(res, {}, '更新成功');
  } catch (error) {
    console.error('[更新活动异常]', error);
    return fail(res, 500, '更新失败');
  }
}

// ============================================
// 获取轮播图列表
// ============================================
async function getCarousels(req, res) {
  try {
    const carousels = await db.query('SELECT * FROM t_carousel ORDER BY sort ASC');
    return success(res, { list: carousels });
  } catch (error) {
    console.error('[获取轮播图异常]', error);
    return fail(res, 500, '获取轮播图列表失败');
  }
}

// ============================================
// 创建轮播图
// ============================================
async function createCarousel(req, res) {
  try {
    const { image, linkType, linkValue, sort } = req.body;

    if (!image) {
      return fail(res, 400, '轮播图图片不能为空');
    }

    await db.insert(
      'INSERT INTO t_carousel (image, link_type, link_value, sort) VALUES (?, ?, ?, ?)',
      [image, linkType || '', linkValue || '', sort || 0]
    );

    return success(res, {}, '创建成功');
  } catch (error) {
    console.error('[创建轮播图异常]', error);
    return fail(res, 500, '创建失败');
  }
}

// ============================================
// 更新轮播图
// ============================================
async function updateCarousel(req, res) {
  try {
    const { image, linkType, linkValue, sort, status } = req.body;

    const updates = [];
    const values = [];

    if (image !== undefined) { updates.push('image = ?'); values.push(image); }
    if (linkType !== undefined) { updates.push('link_type = ?'); values.push(linkType); }
    if (linkValue !== undefined) { updates.push('link_value = ?'); values.push(linkValue); }
    if (sort !== undefined) { updates.push('sort = ?'); values.push(sort); }
    if (status !== undefined) { updates.push('status = ?'); values.push(status ? 1 : 0); }

    if (updates.length === 0) {
      return fail(res, 400, '没有需要更新的信息');
    }

    values.push(req.params.id);
    await db.execute(
      `UPDATE t_carousel SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    return success(res, {}, '更新成功');
  } catch (error) {
    console.error('[更新轮播图异常]', error);
    return fail(res, 500, '更新失败');
  }
}

// ============================================
// 删除轮播图
// ============================================
async function deleteCarousel(req, res) {
  try {
    await db.execute('DELETE FROM t_carousel WHERE id = ?', [req.params.id]);
    return success(res, {}, '删除成功');
  } catch (error) {
    console.error('[删除轮播图异常]', error);
    return fail(res, 500, '删除失败');
  }
}

// ============================================
// 获取系统配置
// ============================================
async function getSystemConfig(req, res) {
  try {
    const configs = await db.query('SELECT * FROM t_system_config ORDER BY id ASC');
    return success(res, { list: configs });
  } catch (error) {
    console.error('[获取系统配置异常]', error);
    return fail(res, 500, '获取配置失败');
  }
}

// ============================================
// 更新系统配置
// ============================================
async function updateSystemConfig(req, res) {
  try {
    const { configs } = req.body;  // configs: [{key: '', value: ''}, ...]

    if (!configs || !Array.isArray(configs)) {
      return fail(res, 400, '配置格式不正确');
    }

    for (const item of configs) {
      await db.execute(
        'UPDATE t_system_config SET config_value = ? WHERE config_key = ?',
        [item.value, item.key]
      );
    }

    return success(res, {}, '配置已更新');
  } catch (error) {
    console.error('[更新系统配置异常]', error);
    return fail(res, 500, '更新配置失败');
  }
}

// ============================================
// 获取管理员列表
// ============================================
async function getAdmins(req, res) {
  try {
    const admins = await db.query(
      'SELECT id, username, nickname, role, status, last_login_time, last_login_ip, created_at FROM t_admin ORDER BY created_at ASC'
    );
    return success(res, { list: admins });
  } catch (error) {
    console.error('[获取管理员列表异常]', error);
    return fail(res, 500, '获取管理员列表失败');
  }
}

// ============================================
// 创建管理员
// ============================================
async function createAdmin(req, res) {
  try {
    const { username, password, nickname, role } = req.body;

    if (!username || !password) {
      return fail(res, 400, '用户名和密码不能为空');
    }

    if (password.length < 6) {
      return fail(res, 400, '密码长度不能小于6位');
    }

    // 检查用户名是否已存在
    const existing = await db.queryOne(
      'SELECT id FROM t_admin WHERE username = ?',
      [username]
    );
    if (existing) {
      return fail(res, 409, '用户名已存在');
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await db.insert(
      'INSERT INTO t_admin (username, password, nickname, role) VALUES (?, ?, ?, ?)',
      [username, hashedPassword, nickname || username, role || 'admin']
    );

    return success(res, {}, '创建成功');
  } catch (error) {
    console.error('[创建管理员异常]', error);
    return fail(res, 500, '创建失败');
  }
}

// ============================================
// 更新管理员状态
// ============================================
async function updateAdminStatus(req, res) {
  try {
    const { status } = req.body;

    // 不能禁用自己
    if (parseInt(req.params.id) === req.currentAdmin.id) {
      return fail(res, 400, '不能禁用自己的账号');
    }

    await db.execute(
      'UPDATE t_admin SET status = ? WHERE id = ? AND role != ?',
      [status ? 1 : 0, req.params.id, 'super']
    );

    return success(res, {}, '状态已更新');
  } catch (error) {
    console.error('[更新管理员状态异常]', error);
    return fail(res, 500, '操作失败');
  }
}

module.exports = {
  login,
  getCurrentAdmin,
  changePassword,
  logout,
  getDashboard,
  getUsers,
  getUserDetail,
  updateUserStatus,
  getMerchants,
  getMerchantDetail,
  auditMerchant,
  setMerchantCommission,
  updateMerchantStatus,
  getRiders,
  getRiderDetail,
  auditRider,
  updateRiderStatus,
  getOrders,
  getOrderDetail,
  handleOrder,
  getWithdraws,
  auditWithdraw,
  getCouponTemplates,
  createCouponTemplate,
  updateCouponTemplate,
  getActivities,
  createActivity,
  updateActivity,
  getCarousels,
  createCarousel,
  updateCarousel,
  deleteCarousel,
  getSystemConfig,
  updateSystemConfig,
  getAdmins,
  createAdmin,
  updateAdminStatus
};
