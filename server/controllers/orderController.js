// ============================================
// 订单控制器
// 处理订单创建、支付、状态流转、退款等核心业务
// ============================================
const db = require('../config/database');
const { success, fail, page } = require('../utils/response');
const { generateOrderNo, generatePickupCode, calcDistance } = require('../utils/common');

// ============================================
// 创建订单（用户下单）
// ============================================
async function createOrder(req, res) {
  try {
    const { merchantId, addressId, items, remark, couponId } = req.body;
    const userId = req.currentUser.userId;

    // ---------- 参数验证 ----------
    if (!merchantId || !addressId || !items || items.length === 0) {
      return fail(res, 400, '商家、地址和商品信息不能为空');
    }

    // ---------- 验证商家是否存在且营业 ----------
    const merchant = await db.queryOne(
      'SELECT * FROM t_merchant WHERE id = ? AND status = 1',
      [merchantId]
    );
    if (!merchant) {
      return fail(res, 400, '商家不存在或已下线');
    }

    // 检查商家营业时间
    const now = new Date();
    const currentTime = now.getHours().toString().padStart(2, '0') + ':' +
      now.getMinutes().toString().padStart(2, '0') + ':' +
      now.getSeconds().toString().padStart(2, '0');

    if (currentTime < merchant.business_hours_start || currentTime > merchant.business_hours_end) {
      return fail(res, 400, '商家已休息，营业时间：' + merchant.business_hours_start + ' - ' + merchant.business_hours_end);
    }

    // ---------- 验证地址 ----------
    const address = await db.queryOne(
      'SELECT * FROM t_user_address WHERE id = ? AND user_id = ?',
      [addressId, userId]
    );
    if (!address) {
      return fail(res, 400, '收货地址不存在');
    }

    // ---------- 检查配送距离 ----------
    if (address.latitude && merchant.latitude) {
      const distance = calcDistance(
        address.latitude, address.longitude,
        merchant.latitude, merchant.longitude
      );
      if (distance > merchant.delivery_radius) {
        return fail(res, 400, '配送距离超出商家配送范围');
      }
    }

    // ---------- 计算订单金额 ----------
    let totalAmount = 0;  // 商品总金额
    const orderItems = [];  // 订单商品明细

    // 获取所有商品信息
    const goodsIds = items.map(item => item.goodsId);
    const goodsList = await db.query(
      'SELECT * FROM t_goods WHERE id IN (?) AND merchant_id = ? AND status = 1',
      [goodsIds, merchantId]
    );

    // 创建商品快速查找映射
    const goodsMap = {};
    goodsList.forEach(g => { goodsMap[g.id] = g; });

    for (const item of items) {
      const goods = goodsMap[item.goodsId];

      if (!goods) {
        return fail(res, 400, '商品(ID:' + item.goodsId + ')不存在或已下架');
      }

      if (goods.stock < item.quantity) {
        return fail(res, 400, '商品【' + goods.name + '】库存不足，剩余库存：' + goods.stock);
      }

      // 处理规格
      let specName = '';
      let unitPrice = parseFloat(goods.price);

      if (item.specIndex !== undefined && goods.specs) {
        try {
          const specs = typeof goods.specs === 'string' ? JSON.parse(goods.specs) : goods.specs;
          if (specs[item.specIndex]) {
            specName = specs[item.specIndex].name || '';
            unitPrice = parseFloat(specs[item.specIndex].price) || unitPrice;
          }
        } catch (e) {
          // 规格解析失败，使用默认价格
        }
      }

      const quantity = parseInt(item.quantity) || 1;
      const itemTotal = unitPrice * quantity;

      orderItems.push({
        goodsId: goods.id,
        goodsName: goods.name,
        goodsImage: goods.image,
        specName: specName,
        price: unitPrice,
        quantity: quantity,
        totalPrice: itemTotal
      });

      totalAmount += itemTotal;
    }

    // 检查起送价
    if (totalAmount < parseFloat(merchant.min_order_amount)) {
      return fail(res, 400, '未达到店铺最低起送价 ¥' + merchant.min_order_amount);
    }

    const deliveryFee = parseFloat(merchant.delivery_fee);
    const packingFee = parseFloat(merchant.packing_fee) || 0;

    // ---------- 计算优惠 ----------
    let discountAmount = 0;

    // 处理优惠券
    if (couponId) {
      const coupon = await db.queryOne(
        'SELECT * FROM t_user_coupon WHERE id = ? AND user_id = ? AND status = 0 AND expire_time > NOW()',
        [couponId, userId]
      );

      if (!coupon) {
        return fail(res, 400, '优惠券不存在或已过期');
      }

      // 检查使用条件
      if (totalAmount < parseFloat(coupon.condition_amount)) {
        return fail(res, 400, '未达到优惠券使用条件，需满¥' + coupon.condition_amount);
      }

      if (coupon.type === 1) {
        // 满减券：直接减金额
        discountAmount = parseFloat(coupon.discount_amount);
      } else if (coupon.type === 2) {
        // 折扣券：按折扣计算
        discountAmount = totalAmount * (1 - parseFloat(coupon.discount_amount) / 10);
      } else if (coupon.type === 3) {
        // 现金券：直接减金额
        discountAmount = parseFloat(coupon.discount_amount);
      }
    }

    // 检查满减活动
    const activities = await db.query(
      `SELECT * FROM t_activity
      WHERE (merchant_id = ? OR merchant_id = 0)
      AND status = 1 AND start_time <= NOW() AND end_time >= NOW()
      AND type = 1 AND condition_amount <= ?`,
      [merchantId, totalAmount]
    );

    for (const activity of activities) {
      const activityDiscount = parseFloat(activity.discount_amount);
      if (activityDiscount > discountAmount) {
        discountAmount = activityDiscount;
      }
    }

    // 确保优惠金额不超过订单总额
    if (discountAmount > totalAmount) {
      discountAmount = totalAmount;
    }

    const payAmount = Math.max(0, totalAmount + deliveryFee + packingFee - discountAmount);

    // ---------- 创建订单（事务） ----------
    const connection = await db.beginTransaction();
    let orderId;

    try {
      const orderNo = generateOrderNo();
      const pickupCode = generatePickupCode();
      const addressSnapshot = JSON.stringify({
        contactName: address.contact_name,
        contactPhone: address.contact_phone,
        gender: address.gender,
        address: address.province + address.city + address.district + address.address + address.house_number,
        latitude: address.latitude,
        longitude: address.longitude
      });

      // 插入订单主表
      const result = await db.queryInTransaction(connection,
        `INSERT INTO t_order
        (order_no, user_id, merchant_id, user_address_id, address_snapshot,
        total_amount, delivery_fee, packing_fee, discount_amount, pay_amount,
        coupon_id, remark, pickup_code, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [orderNo, userId, merchantId, addressId, addressSnapshot,
          totalAmount.toFixed(2), deliveryFee.toFixed(2), packingFee.toFixed(2),
          discountAmount.toFixed(2), payAmount.toFixed(2),
          couponId || 0, remark || '', pickupCode]
      );

      orderId = result.insertId;

      // 插入订单商品明细
      for (const item of orderItems) {
        await db.queryInTransaction(connection,
          `INSERT INTO t_order_item
          (order_id, goods_id, goods_name, goods_image, spec_name, price, quantity, total_price)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [orderId, item.goodsId, item.goodsName, item.goodsImage,
            item.specName, item.price, item.quantity, item.totalPrice]
        );

        // 扣减库存
        await db.queryInTransaction(connection,
          'UPDATE t_goods SET stock = stock - ?, monthly_sales = monthly_sales + ? WHERE id = ? AND stock >= ?',
          [item.quantity, item.quantity, item.goodsId, item.quantity]
        );
      }

      // 如果使用了优惠券，标记为已使用
      if (couponId) {
        await db.queryInTransaction(connection,
          'UPDATE t_user_coupon SET status = 1, used_at = NOW(), used_order_id = ? WHERE id = ?',
          [orderId, couponId]
        );
      }

      // 记录订单日志
      await db.queryInTransaction(connection,
        'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
        [orderId, 'user', userId, '创建订单', '用户提交了订单']
      );

      await db.commit(connection);
    } catch (error) {
      await db.rollback(connection);
      throw error;
    }

    // 查询完整订单信息
    const order = await db.queryOne('SELECT * FROM t_order WHERE id = ?', [orderId]);
    const orderItemList = await db.query('SELECT * FROM t_order_item WHERE order_id = ?', [orderId]);

    return success(res, {
      order: order,
      items: orderItemList
    }, '下单成功');

  } catch (error) {
    console.error('[创建订单异常]', error);
    return fail(res, 500, '下单失败，请稍后再试');
  }
}

// ============================================
// 获取用户订单列表
// ============================================
async function getUserOrders(req, res) {
  try {
    const { status, page: pageNum = 1, pageSize: ps = 10 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;
    const userId = req.currentUser.userId;

    let whereClause = 'WHERE user_id = ?';
    let params = [userId];

    if (status !== undefined && status !== '') {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    const totalResult = await db.queryOne(
      `SELECT COUNT(*) as total FROM t_order ${whereClause}`,
      params
    );

    const orders = await db.query(
      `SELECT o.*, m.name as merchant_name, m.logo as merchant_logo
      FROM t_order o
      LEFT JOIN t_merchant m ON o.merchant_id = m.id
      ${whereClause}
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    // 获取每个订单的商品信息（第一条商品）
    for (let order of orders) {
      const firstItem = await db.queryOne(
        'SELECT goods_name, goods_image, quantity FROM t_order_item WHERE order_id = ? LIMIT 1',
        [order.id]
      );
      const itemCount = await db.queryOne(
        'SELECT COUNT(*) as count FROM t_order_item WHERE order_id = ?',
        [order.id]
      );
      order.firstItem = firstItem;
      order.itemCount = itemCount.count;
    }

    return page(res, orders, totalResult.total, parseInt(pageNum), pageSize);

  } catch (error) {
    console.error('[获取用户订单列表异常]', error);
    return fail(res, 500, '获取订单列表失败');
  }
}

// ============================================
// 获取用户订单详情
// ============================================
async function getUserOrderDetail(req, res) {
  try {
    const orderId = req.params.id;
    const userId = req.currentUser.userId;

    const order = await db.queryOne(
      `SELECT o.*, m.name as merchant_name, m.logo as merchant_logo, m.phone as merchant_phone,
      m.latitude as merchant_lat, m.longitude as merchant_lng,
      m.address as merchant_address
      FROM t_order o
      LEFT JOIN t_merchant m ON o.merchant_id = m.id
      WHERE o.id = ? AND o.user_id = ?`,
      [orderId, userId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    // 获取订单商品列表
    const items = await db.query('SELECT * FROM t_order_item WHERE order_id = ?', [orderId]);

    // 获取订单操作日志
    const logs = await db.query(
      'SELECT * FROM t_order_log WHERE order_id = ? ORDER BY created_at ASC',
      [orderId]
    );

    // 如果有骑手信息，获取骑手位置和联系方式
    let rider = null;
    if (order.rider_id > 0) {
      rider = await db.queryOne(
        'SELECT id, real_name, phone, avatar, latitude, longitude FROM t_rider WHERE id = ?',
        [order.rider_id]
      );
      if (rider) {
        rider.phone = rider.phone ? rider.phone.substring(0, 3) + '****' + rider.phone.substring(7) : '';
      }
    }

    return success(res, {
      order,
      items,
      logs,
      rider
    });

  } catch (error) {
    console.error('[获取订单详情异常]', error);
    return fail(res, 500, '获取订单详情失败');
  }
}

// ============================================
// 取消订单（仅待支付状态可以取消）
// ============================================
async function cancelOrder(req, res) {
  try {
    const { orderId, reason } = req.body;
    const userId = req.currentUser.userId;

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND user_id = ?',
      [orderId, userId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    if (order.status !== 1) {
      return fail(res, 400, '当前订单状态不可取消');
    }

    const connection = await db.beginTransaction();
    try {
      // 更新订单状态
      await db.queryInTransaction(connection,
        'UPDATE t_order SET status = 2, cancel_reason = ? WHERE id = ?',
        [reason || '用户主动取消', orderId]
      );

      // 恢复库存
      const items = await db.queryInTransaction(connection,
        'SELECT * FROM t_order_item WHERE order_id = ?',
        [orderId]
      );
      for (const item of items) {
        await db.queryInTransaction(connection,
          'UPDATE t_goods SET stock = stock + ?, monthly_sales = GREATEST(monthly_sales - ?, 0) WHERE id = ?',
          [item.quantity, item.quantity, item.goods_id]
        );
      }

      // 恢复优惠券
      if (order.coupon_id > 0) {
        await db.queryInTransaction(connection,
          'UPDATE t_user_coupon SET status = 0, used_at = NULL, used_order_id = 0 WHERE id = ?',
          [order.coupon_id]
        );
      }

      // 记录日志
      await db.queryInTransaction(connection,
        'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
        [orderId, 'user', userId, '取消订单', '用户取消了订单，原因：' + (reason || '无')]
      );

      await db.commit(connection);
    } catch (error) {
      await db.rollback(connection);
      throw error;
    }

    return success(res, {}, '订单已取消');

  } catch (error) {
    console.error('[取消订单异常]', error);
    return fail(res, 500, '取消订单失败');
  }
}

// ============================================
// 申请退款
// ============================================
async function refundOrder(req, res) {
  try {
    const { orderId, reason } = req.body;
    const userId = req.currentUser.userId;

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND user_id = ?',
      [orderId, userId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    // 已支付但未完成的订单才可以退款
    if (order.status !== 3 && order.status !== 4) {
      return fail(res, 400, '当前订单状态不支持退款');
    }

    await db.execute(
      'UPDATE t_order SET status = 7, refund_reason = ? WHERE id = ?',
      [reason || '用户申请退款', orderId]
    );

    // 记录日志
    await db.insert(
      'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
      [orderId, 'user', userId, '申请退款', '用户申请退款，原因：' + (reason || '无')]
    );

    return success(res, {}, '退款申请已提交，请等待处理');

  } catch (error) {
    console.error('[申请退款异常]', error);
    return fail(res, 500, '申请退款失败');
  }
}

// ============================================
// 删除订单（已完成或已取消的订单可以删除）
// ============================================
async function deleteOrder(req, res) {
  try {
    const orderId = req.params.id;
    const userId = req.currentUser.userId;

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND user_id = ?',
      [orderId, userId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    if (order.status !== 2 && order.status !== 6 && order.status !== 8) {
      return fail(res, 400, '仅已完成或已取消的订单可以删除');
    }

    // 软删除：用status=99标记为已删除（对用户隐藏）
    await db.execute(
      'UPDATE t_order SET status = 99 WHERE id = ?',
      [orderId]
    );

    return success(res, {}, '删除成功');

  } catch (error) {
    console.error('[删除订单异常]', error);
    return fail(res, 500, '删除订单失败');
  }
}

// ============================================
// 获取订单物流追踪信息
// ============================================
async function getOrderTracking(req, res) {
  try {
    const orderId = req.params.id;
    const userId = req.currentUser.userId;

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND user_id = ?',
      [orderId, userId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    // 获取骑手最新位置
    let rider = null;
    if (order.rider_id > 0) {
      rider = await db.queryOne(
        'SELECT id, real_name, phone, avatar, latitude, longitude FROM t_rider WHERE id = ?',
        [order.rider_id]
      );
      if (rider) {
        rider.phone = rider.phone ? rider.phone.substring(0, 3) + '****' + rider.phone.substring(7) : '';
      }
    }

    // 解析地址快照
    let addressSnapshot = {};
    if (order.address_snapshot) {
      try { addressSnapshot = JSON.parse(order.address_snapshot); } catch (e) {}
    }

    // 获取商家位置
    const merchant = await db.queryOne(
      'SELECT name, latitude, longitude, address FROM t_merchant WHERE id = ?',
      [order.merchant_id]
    );

    return success(res, {
      order,
      rider,
      addressSnapshot,
      merchant
    });

  } catch (error) {
    console.error('[获取追踪信息异常]', error);
    return fail(res, 500, '获取追踪信息失败');
  }
}

// ============================================
// 获取商家订单列表
// ============================================
async function getMerchantOrders(req, res) {
  try {
    const merchantId = req.currentUser.merchantId;
    const { status, page: pageNum = 1, pageSize: ps = 10 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    let whereClause = 'WHERE o.merchant_id = ? AND o.status != 99';
    let params = [merchantId];

    if (status !== undefined && status !== '') {
      if (status === 'new') {
        // 新订单：待支付和已支付待接单
        whereClause += ' AND o.status IN (1, 3)';
      } else if (status === 'processing') {
        // 进行中：已接单
        whereClause += ' AND o.status IN (4, 5)';
      } else if (status === 'completed') {
        // 已完成
        whereClause += ' AND o.status = 6';
      } else {
        whereClause += ' AND o.status = ?';
        params.push(status);
      }
    }

    const totalResult = await db.queryOne(
      `SELECT COUNT(*) as total FROM t_order o ${whereClause}`,
      params
    );

    const orders = await db.query(
      `SELECT o.*, u.nickname as user_nickname, u.phone as user_phone
      FROM t_order o
      LEFT JOIN t_user u ON o.user_id = u.id
      ${whereClause}
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    // 处理用户手机号脱敏
    orders.forEach(o => {
      o.user_phone = o.user_phone ? o.user_phone.substring(0, 3) + '****' + o.user_phone.substring(7) : '';
    });

    return page(res, orders, totalResult.total, parseInt(pageNum), pageSize);

  } catch (error) {
    console.error('[获取商家订单列表异常]', error);
    return fail(res, 500, '获取订单列表失败');
  }
}

// ============================================
// 获取商家订单详情
// ============================================
async function getMerchantOrderDetail(req, res) {
  try {
    const orderId = req.params.id;
    const merchantId = req.currentUser.merchantId;

    const order = await db.queryOne(
      `SELECT o.*, u.nickname, u.phone as user_phone
      FROM t_order o
      LEFT JOIN t_user u ON o.user_id = u.id
      WHERE o.id = ? AND o.merchant_id = ?`,
      [orderId, merchantId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    const items = await db.query('SELECT * FROM t_order_item WHERE order_id = ?', [orderId]);
    const logs = await db.query('SELECT * FROM t_order_log WHERE order_id = ? ORDER BY created_at ASC', [orderId]);

    // 解析地址快照
    let addressSnapshot = {};
    if (order.address_snapshot) {
      try { addressSnapshot = JSON.parse(order.address_snapshot); } catch (e) {}
    }

    return success(res, {
      order,
      items,
      logs,
      addressSnapshot
    });

  } catch (error) {
    console.error('[获取商家订单详情异常]', error);
    return fail(res, 500, '获取订单详情失败');
  }
}

// ============================================
// 商家接单
// ============================================
async function acceptOrder(req, res) {
  try {
    const { orderId } = req.body;
    const merchantId = req.currentUser.merchantId;

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND merchant_id = ?',
      [orderId, merchantId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    if (order.status !== 3) {
      return fail(res, 400, '当前订单状态不可接单');
    }

    // 更新订单状态为"商家已接单"
    await db.execute(
      'UPDATE t_order SET status = 4 WHERE id = ?',
      [orderId]
    );

    // 记录日志
    await db.insert(
      'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
      [orderId, 'merchant', merchantId, '接单', '商家已接单，正在准备餐品']
    );

    return success(res, {}, '接单成功');

  } catch (error) {
    console.error('[商家接单异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 商家拒单
// ============================================
async function rejectOrder(req, res) {
  try {
    const { orderId, reason } = req.body;
    const merchantId = req.currentUser.merchantId;

    if (!reason) {
      return fail(res, 400, '请填写拒单原因');
    }

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND merchant_id = ?',
      [orderId, merchantId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    if (order.status !== 3) {
      return fail(res, 400, '当前订单状态不可拒单');
    }

    // 拒单，状态变为已取消，并启动退款流程
    const connection = await db.beginTransaction();
    try {
      await db.queryInTransaction(connection,
        'UPDATE t_order SET status = 9, cancel_reason = ? WHERE id = ?',
        ['商家拒单：' + reason, orderId]
      );

      // 恢复库存
      const items = await db.queryInTransaction(connection,
        'SELECT * FROM t_order_item WHERE order_id = ?',
        [orderId]
      );
      for (const item of items) {
        await db.queryInTransaction(connection,
          'UPDATE t_goods SET stock = stock + ? WHERE id = ?',
          [item.quantity, item.goods_id]
        );
      }

      // 恢复优惠券
      if (order.coupon_id > 0 && order.pay_status === 1) {
        await db.queryInTransaction(connection,
          'UPDATE t_user_coupon SET status = 0, used_at = NULL, used_order_id = 0 WHERE id = ?',
          [order.coupon_id]
        );
      }

      await db.queryInTransaction(connection,
        'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
        [orderId, 'merchant', merchantId, '拒单', '商家拒绝接单，原因：' + reason]
      );

      await db.commit(connection);
    } catch (error) {
      await db.rollback(connection);
      throw error;
    }

    return success(res, {}, '已拒单');

  } catch (error) {
    console.error('[商家拒单异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 商家确认出餐
// ============================================
async function readyOrder(req, res) {
  try {
    const { orderId } = req.body;
    const merchantId = req.currentUser.merchantId;

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND merchant_id = ?',
      [orderId, merchantId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    if (order.status !== 4) {
      return fail(res, 400, '当前订单状态不可操作');
    }

    // 如果有骑手，状态变为配送中；否则等待骑手接单
    let newStatus = order.rider_id > 0 ? 5 : 4;

    // 实际上出餐后应该通知骑手，所以如果有骑手就变为配送中
    await db.execute(
      'UPDATE t_order SET status = ? WHERE id = ?',
      [newStatus, orderId]
    );

    await db.insert(
      'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
      [orderId, 'merchant', merchantId, '已出餐', '商家已出餐，等待骑手取餐']
    );

    return success(res, {}, '已确认出餐');

  } catch (error) {
    console.error('[确认出餐异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 获取骑手订单列表
// ============================================
async function getRiderOrders(req, res) {
  try {
    const riderId = req.currentUser.riderId;
    const { status, page: pageNum = 1, pageSize: ps = 10 } = req.query;
    const pageSize = parseInt(ps);
    const offset = (parseInt(pageNum) - 1) * pageSize;

    let whereClause = 'WHERE o.rider_id = ? AND o.status != 99';
    let params = [riderId];

    if (status !== undefined && status !== '') {
      whereClause += ' AND o.status = ?';
      params.push(status);
    }

    const totalResult = await db.queryOne(
      `SELECT COUNT(*) as total FROM t_order o ${whereClause}`,
      params
    );

    const orders = await db.query(
      `SELECT o.*, m.name as merchant_name, m.address as merchant_address,
      m.latitude as merchant_lat, m.longitude as merchant_lng
      FROM t_order o
      LEFT JOIN t_merchant m ON o.merchant_id = m.id
      ${whereClause}
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    return page(res, orders, totalResult.total, parseInt(pageNum), pageSize);

  } catch (error) {
    console.error('[获取骑手订单列表异常]', error);
    return fail(res, 500, '获取订单列表失败');
  }
}

// ============================================
// 获取骑手订单详情
// ============================================
async function getRiderOrderDetail(req, res) {
  try {
    const orderId = req.params.id;
    const riderId = req.currentUser.riderId;

    const order = await db.queryOne(
      `SELECT o.*, m.name as merchant_name, m.phone as merchant_phone,
      m.address as merchant_address, m.latitude as merchant_lat, m.longitude as merchant_lng
      FROM t_order o
      LEFT JOIN t_merchant m ON o.merchant_id = m.id
      WHERE o.id = ? AND o.rider_id = ?`,
      [orderId, riderId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    const items = await db.query('SELECT * FROM t_order_item WHERE order_id = ?', [orderId]);

    let addressSnapshot = {};
    if (order.address_snapshot) {
      try { addressSnapshot = JSON.parse(order.address_snapshot); } catch (e) {}
    }

    return success(res, {
      order,
      items,
      addressSnapshot
    });

  } catch (error) {
    console.error('[获取骑手订单详情异常]', error);
    return fail(res, 500, '获取订单详情失败');
  }
}

// ============================================
// 获取待配送订单列表（骑手抢单大厅）
// ============================================
async function getPendingDeliveryOrders(req, res) {
  try {
    const { latitude, longitude } = req.query;

    // 查询已支付待接单的订单和已出餐等待配送的订单
    const orders = await db.query(
      `SELECT o.*, m.name as merchant_name, m.address as merchant_address,
      m.latitude as merchant_lat, m.longitude as merchant_lng
      FROM t_order o
      LEFT JOIN t_merchant m ON o.merchant_id = m.id
      WHERE o.status IN (3, 4) AND o.rider_id = 0
      ORDER BY o.created_at ASC`
    );

    // 如果骑手提供了位置，计算距离
    if (latitude && longitude && orders.length > 0) {
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);
      orders.forEach(o => {
        if (o.merchant_lat && o.merchant_lng) {
          o.merchant_distance = calcDistance(lat, lng, parseFloat(o.merchant_lat), parseFloat(o.merchant_lng));
        } else {
          o.merchant_distance = -1;
        }
      });
      orders.sort((a, b) => a.merchant_distance - b.merchant_distance);
    }

    return success(res, { list: orders });

  } catch (error) {
    console.error('[获取待配送订单异常]', error);
    return fail(res, 500, '获取订单列表失败');
  }
}

// ============================================
// 骑手抢单
// ============================================
async function grabOrder(req, res) {
  try {
    const { orderId } = req.body;
    const riderId = req.currentUser.riderId;

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND status IN (3, 4) AND rider_id = 0',
      [orderId]
    );

    if (!order) {
      return fail(res, 400, '该订单已被其他骑手接单或已过期');
    }

    await db.execute(
      'UPDATE t_order SET rider_id = ?, status = CASE WHEN status = 3 THEN 4 ELSE status END WHERE id = ?',
      [riderId, orderId]
    );

    // 更新骑手状态为配送中
    await db.execute(
      'UPDATE t_rider SET status = 4, online_status = 2 WHERE id = ?',
      [riderId]
    );

    await db.insert(
      'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
      [orderId, 'rider', riderId, '抢单', '骑手已抢单']
    );

    return success(res, {}, '抢单成功');

  } catch (error) {
    console.error('[骑手抢单异常]', error);
    return fail(res, 500, '抢单失败');
  }
}

// ============================================
// 骑手取餐确认
// ============================================
async function pickupOrder(req, res) {
  try {
    const { orderId } = req.body;
    const riderId = req.currentUser.riderId;

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND rider_id = ?',
      [orderId, riderId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    if (order.status !== 4 && order.status !== 5) {
      return fail(res, 400, '当前订单状态不可取餐');
    }

    await db.execute(
      'UPDATE t_order SET status = 5 WHERE id = ?',
      [orderId]
    );

    await db.insert(
      'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
      [orderId, 'rider', riderId, '已取餐', '骑手已取餐，正在配送中']
    );

    return success(res, {}, '取餐确认成功');

  } catch (error) {
    console.error('[取餐确认异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 骑手送达确认
// ============================================
async function deliverOrder(req, res) {
  try {
    const { orderId } = req.body;
    const riderId = req.currentUser.riderId;

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND rider_id = ?',
      [orderId, riderId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    if (order.status !== 5) {
      return fail(res, 400, '当前订单状态不可确认送达');
    }

    await db.execute(
      'UPDATE t_order SET status = 6, actual_delivery_time = NOW() WHERE id = ?',
      [orderId]
    );

    // 更新骑手统计数据
    await db.execute(
      'UPDATE t_rider SET total_orders = total_orders + 1, status = 1, online_status = 1 WHERE id = ?',
      [riderId]
    );

    // 计算骑手收入（从系统配置获取配送佣金）
    const deliveryCommission = await db.queryOne(
      'SELECT config_value FROM t_system_config WHERE config_key = ?',
      ['rider_delivery_commission']
    );
    const commission = parseFloat(deliveryCommission ? deliveryCommission.config_value : '4.00');

    await db.execute(
      'UPDATE t_rider SET balance = balance + ?, total_income = total_income + ? WHERE id = ?',
      [commission, commission, riderId]
    );

    // 更新商家销量
    await db.execute(
      'UPDATE t_merchant SET monthly_sales = monthly_sales + 1 WHERE id = ?',
      [order.merchant_id]
    );

    await db.insert(
      'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
      [orderId, 'rider', riderId, '已送达', '骑手已将订单送达']
    );

    return success(res, {}, '送达确认成功');

  } catch (error) {
    console.error('[送达确认异常]', error);
    return fail(res, 500, '操作失败');
  }
}

// ============================================
// 骑手异常上报
// ============================================
async function reportIssue(req, res) {
  try {
    const { orderId, description } = req.body;
    const riderId = req.currentUser.riderId;

    if (!description) {
      return fail(res, 400, '请描述异常情况');
    }

    const order = await db.queryOne(
      'SELECT * FROM t_order WHERE id = ? AND rider_id = ?',
      [orderId, riderId]
    );

    if (!order) {
      return fail(res, 404, '订单不存在');
    }

    await db.insert(
      'INSERT INTO t_order_log (order_id, operator_type, operator_id, action, description) VALUES (?, ?, ?, ?, ?)',
      [orderId, 'rider', riderId, '异常上报', '骑手上报异常：' + description]
    );

    return success(res, {}, '异常已上报，客服将尽快处理');

  } catch (error) {
    console.error('[异常上报异常]', error);
    return fail(res, 500, '上报失败');
  }
}

module.exports = {
  createOrder,
  getUserOrders,
  getUserOrderDetail,
  cancelOrder,
  refundOrder,
  deleteOrder,
  getOrderTracking,
  getMerchantOrders,
  getMerchantOrderDetail,
  acceptOrder,
  rejectOrder,
  readyOrder,
  getRiderOrders,
  getRiderOrderDetail,
  getPendingDeliveryOrders,
  grabOrder,
  pickupOrder,
  deliverOrder,
  reportIssue
};
