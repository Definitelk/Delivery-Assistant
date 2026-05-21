// ============================================
// 文件上传中间件模块
// 使用multer处理文件上传，支持图片类型过滤
// ============================================
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const config = require('../config');
const { fail } = require('../utils/response');

// 确保上传目录存在
const uploadDir = path.resolve(__dirname, '..', config.uploadDir);
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// ============================================
// 配置multer存储引擎
// 文件命名规则：时间戳_随机数.扩展名
// ============================================
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    // 按日期创建子目录，方便管理
    const dateDir = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const fullDir = path.join(uploadDir, dateDir);
    if (!fs.existsSync(fullDir)) {
      fs.mkdirSync(fullDir, { recursive: true });
    }
    cb(null, fullDir);
  },
  filename: function (req, file, cb) {
    // 生成唯一文件名
    const ext = path.extname(file.originalname).toLowerCase();
    const filename = Date.now() + '_' + Math.round(Math.random() * 1E9) + ext;
    cb(null, filename);
  }
});

// ============================================
// 文件类型过滤器
// 只允许上传图片类型文件
// ============================================
function fileFilter(req, file, cb) {
  if (config.allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('不支持的文件类型，仅允许上传 JPG、PNG、GIF、WebP 格式图片'), false);
  }
}

// 创建multer实例
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: config.maxFileSize,  // 5MB限制
    files: 9                       // 单次最多上传9张图片
  }
});

// ============================================
// 上传错误处理中间件
// ============================================
function uploadErrorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return fail(res, 413, '文件大小不能超过5MB');
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return fail(res, 413, '单次最多上传9张图片');
    }
    return fail(res, 400, '文件上传失败');
  }
  if (err) {
    return fail(res, 400, err.message);
  }
  next();
}

module.exports = {
  upload,
  uploadErrorHandler,
  // 常用的上传配置
  singleImage: upload.single('image'),     // 上传单张图片（字段名为image）
  multipleImages: upload.array('images', 9), // 上传多张图片（字段名为images，最多9张）
  singleFile: upload.single('file')         // 上传单个文件（字段名为file）
};
