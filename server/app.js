// ============================================
// 外卖平台后端服务 - 主入口文件
// Express 4.x 服务器
// ============================================
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const session = require('express-session');
const path = require('path');
const config = require('./config');
const { errorHandler } = require('./utils/response');

// ---------- 创建Express应用 ----------
const app = express();

// ---------- 基础安全中间件 ----------
// helmet：设置HTTP安全头，防止常见Web漏洞
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }  // 允许跨域加载上传的图片
}));

// ---------- CORS跨域配置 ----------
// 允许微信小程序和管理后台跨域访问
app.use(cors({
  origin: '*',  // 小程序可以设置具体域名以增强安全性
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// ---------- 请求体解析 ----------
app.use(express.json({ limit: '10mb' }));        // 解析JSON请求体，最大10MB
app.use(express.urlencoded({ extended: true, limit: '10mb' })); // 解析URL编码请求体

// ---------- 全局限流配置 ----------
// 防止恶意请求和DDoS攻击，每个IP每分钟最多200次请求
const globalLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1分钟窗口
  max: 200,             // 限制200次请求
  message: { code: 429, message: '请求过于频繁，请稍后再试', data: {} },
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api', globalLimiter);

// ---------- Session配置（用于Web管理后台） ----------
app.use(session({
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false,        // 生产环境使用HTTPS时改为true
    httpOnly: true,       // 防止XSS获取Cookie
    maxAge: 24 * 60 * 60 * 1000  // 24小时过期
  }
}));

// ---------- 静态文件服务 ----------
// 提供上传文件和管理后台静态资源的访问
app.use('/uploads', express.static(path.join(__dirname, 'public', 'uploads')));
app.use('/admin', express.static(path.join(__dirname, 'public')));

// ---------- API路由挂载 ----------
// 用户端API
const userRoutes = require('./routes/user');
app.use('/api/user', userRoutes);

// 商家端API
const merchantRoutes = require('./routes/merchant');
app.use('/api/merchant', merchantRoutes);

// 骑手端API
const riderRoutes = require('./routes/rider');
app.use('/api/rider', riderRoutes);

// 订单API
const orderRoutes = require('./routes/order');
app.use('/api/order', orderRoutes);

// 通用API（上传、定位等）
const commonRoutes = require('./routes/common');
app.use('/api/common', commonRoutes);

// 管理后台API
const adminRoutes = require('./routes/admin');
app.use('/api/admin', adminRoutes);

// ---------- Web管理后台页面路由 ----------
// SPA模式：所有/admin/* 的页面请求都返回index.html
app.get('/admin*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ code: 404, message: 'API接口不存在', data: {} });
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ---------- 404处理 ----------
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ code: 404, message: '接口不存在', data: {} });
  }
  res.status(404).send('页面不存在');
});

// ---------- 全局错误处理 ----------
app.use(errorHandler);

// ---------- 启动服务器 ----------
app.listen(config.port, () => {
  console.log('========================================');
  console.log('  本地外卖平台后端服务已启动');
  console.log('  端口：' + config.port);
  console.log('  环境：' + (process.env.NODE_ENV || 'development'));
  console.log('  API地址：http://localhost:' + config.port + '/api');
  console.log('  管理后台：http://localhost:' + config.port + '/admin');
  console.log('========================================');
});

module.exports = app;
