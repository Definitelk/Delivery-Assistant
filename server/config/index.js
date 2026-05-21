// ============================================
// 系统配置文件
// 所有需要用户手动修改的配置项都用【】标注
// ============================================

module.exports = {
  // ---------- 服务器配置 ----------
  // 服务器运行端口
  port: 3000,

  // ---------- MySQL数据库配置 ----------
  // 【请修改为你的MySQL数据库信息】
  database: {
    host: '127.0.0.1',           // 【数据库服务器IP地址，本地开发一般为127.0.0.1】
    port: 3306,                    // 【数据库端口，MySQL默认为3306】
    user: 'root',                  // 【数据库用户名】
    password: '【你的MySQL密码】',   // 【数据库密码】
    database: 'takeout_platform',  // 数据库名称，不需要修改
    waitForConnections: true,
    connectionLimit: 20,           // 连接池最大连接数
    queueLimit: 0
  },

  // ---------- JWT认证配置 ----------
  // 【请修改JWT密钥为你自己定义的随机字符串，越长越安全】
  jwt: {
    secret: '【自定义JWT密钥，例如：f8a7b3c2d1e6f9a0b4c8d2e5f7a1b3c6】',
    expiresIn: '7d'               // token过期时间
  },

  // ---------- 微信小程序配置 ----------
  // 【请在微信公众平台 https://mp.weixin.qq.com 获取以下信息】
  wechat: {
    // 用户端小程序
    user: {
      appId: '【用户端小程序AppID】',
      appSecret: '【用户端小程序AppSecret】'
    },
    // 商家端小程序
    merchant: {
      appId: '【商家端小程序AppID】',
      appSecret: '【商家端小程序AppSecret】'
    },
    // 骑手端小程序
    rider: {
      appId: '【骑手端小程序AppID】',
      appSecret: '【骑手端小程序AppSecret】'
    },
    // 微信支付商户号配置
    pay: {
      mchId: '【微信支付商户号】',
      apiKey: '【微信支付API密钥】',
      notifyUrl: 'https://【你的域名】/api/pay/notify',  // 支付回调地址
      refundNotifyUrl: 'https://【你的域名】/api/pay/refund-notify'  // 退款回调地址
    }
  },

  // ---------- 高德地图配置 ----------
  // 【请在高德开放平台 https://lbs.amap.com 获取Key】
  amap: {
    key: '【高德地图Web API Key】',
    jsKey: '【高德地图JS API Key，用于Web后台】'
  },

  // ---------- 阿里云短信配置 ----------
  // 【请在阿里云短信服务控制台获取以下信息】
  aliyunSms: {
    accessKeyId: '【阿里云AccessKey ID】',
    accessKeySecret: '【阿里云AccessKey Secret】',
    signName: '【短信签名，例如：本地外卖】',
    templateCode: {
      login: '【登录验证码短信模板CODE】',
      register: '【注册验证码短信模板CODE】',
      notify: '【通知类短信模板CODE】'
    }
  },

  // ---------- 文件上传配置 ----------
  // 上传文件存储目录
  uploadDir: './public/uploads',
  // 允许上传的文件类型
  allowedFileTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  // 最大文件大小（字节），默认5MB
  maxFileSize: 5 * 1024 * 1024,

  // ---------- 管理后台配置 ----------
  // 管理后台访问路径
  adminPath: '/admin',
  // Session密钥
  sessionSecret: '【自定义Session密钥，随机字符串】'
};
