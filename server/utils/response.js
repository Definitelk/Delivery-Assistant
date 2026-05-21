// ============================================
// 统一响应格式工具模块
// 所有API接口使用此模块返回统一格式的JSON数据
// 格式：{ code: 200, message: "success", data: {} }
// ============================================

// ============================================
// 成功响应
// ============================================
function success(res, data = {}, message = 'success') {
  return res.json({
    code: 200,
    message: message,
    data: data
  });
}

// ============================================
// 失败响应
// ============================================
function fail(res, code = 500, message = '服务器内部错误', data = {}) {
  return res.json({
    code: code,
    message: message,
    data: data
  });
}

// ============================================
// 分页响应
// ============================================
function page(res, list = [], total = 0, page = 1, pageSize = 10) {
  return res.json({
    code: 200,
    message: 'success',
    data: {
      list: list,
      total: total,
      page: page,
      pageSize: pageSize,
      totalPages: Math.ceil(total / pageSize)
    }
  });
}

// ============================================
// 统一错误处理中间件
// ============================================
function errorHandler(err, req, res, next) {
  console.error('[服务器错误]', err);

  // 记录错误日志
  const errorMsg = err.message || '未知错误';
  const errorStack = err.stack || '';

  if (err.code === 'LIMIT_FILE_SIZE') {
    return fail(res, 413, '文件大小超过限制');
  }

  if (err.code === 'ER_DUP_ENTRY') {
    return fail(res, 409, '数据已存在，请勿重复提交');
  }

  return fail(res, 500, errorMsg);
}

module.exports = {
  success,
  fail,
  page,
  errorHandler
};
