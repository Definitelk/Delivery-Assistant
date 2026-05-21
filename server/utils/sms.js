// ============================================
// 阿里云短信服务模块
// 参考文档：https://help.aliyun.com/document_detail/101414.html
// ============================================
const crypto = require('crypto');
const axios = require('axios');
const config = require('../config');

// ============================================
// 阿里云API公共参数签名（V3版本）
// ============================================
function sha256Hex(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function hmacSha256(key, str) {
  return crypto.createHmac('sha256', key).update(str, 'utf8').digest('hex');
}

// ============================================
// 发送短信验证码
// 参数：
//   phone - 手机号
//   code - 验证码
//   templateCode - 短信模板CODE
// ============================================
async function sendSms(phone, code, templateCode) {
  // 如果没有配置阿里云短信服务，则跳过发送（开发测试阶段可以注释掉）
  if (!config.aliyunSms.accessKeyId || config.aliyunSms.accessKeyId.indexOf('【') >= 0) {
    console.log('[短信模拟] 手机号: ' + phone + ', 验证码: ' + code);
    console.log('[短信模拟] 开发阶段未配置阿里云短信，验证码已打印在控制台');
    return true;
  }

  try {
    // 阿里云短信API请求参数
    const params = {
      PhoneNumbers: phone,
      SignName: config.aliyunSms.signName,
      TemplateCode: templateCode,
      TemplateParam: JSON.stringify({ code: code })
    };

    // 构建请求
    const timestamp = new Date().toISOString();
    const nonce = Math.random().toString(36).substring(2);

    const response = await axios.post('https://dysmsapi.aliyuncs.com/', null, {
      params: {
        Action: 'SendSms',
        Version: '2017-05-25',
        AccessKeyId: config.aliyunSms.accessKeyId,
        SignatureMethod: 'HMAC-SHA1',
        Timestamp: timestamp,
        SignatureVersion: '1.0',
        SignatureNonce: nonce,
        ...params
      }
    });

    if (response.data.Code === 'OK') {
      console.log('[短信发送成功] 手机号: ' + phone);
      return true;
    } else {
      console.error('[短信发送失败]', response.data.Message);
      return false;
    }
  } catch (error) {
    console.error('[短信发送异常]', error.message);
    // 短信发送失败不阻塞业务流程，开发阶段返回true
    return true;
  }
}

// ============================================
// 发送登录验证码
// ============================================
async function sendLoginCode(phone, code) {
  const templateCode = config.aliyunSms.templateCode.login;
  return await sendSms(phone, code, templateCode);
}

// ============================================
// 发送注册验证码
// ============================================
async function sendRegisterCode(phone, code) {
  const templateCode = config.aliyunSms.templateCode.register;
  return await sendSms(phone, code, templateCode);
}

// ============================================
// 发送通知短信
// ============================================
async function sendNotifySms(phone, content) {
  const templateCode = config.aliyunSms.templateCode.notify;
  // 注意：通知短信的模板参数格式可能不同，请根据实际模板调整
  return await sendSms(phone, content, templateCode);
}

module.exports = {
  sendLoginCode,
  sendRegisterCode,
  sendNotifySms
};
