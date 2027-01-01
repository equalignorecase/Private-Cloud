'use strict';

const rateLimit = require('express-rate-limit');
const { sendError } = require('../utils/response');

function createRateLimiter({ windowMs, max, code, message, keyGenerator }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    handler: (req, res) => sendError(res, 429, code, message)
  });
}

const shareVerifyRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number.parseInt(process.env.SHARE_VERIFY_RATE_LIMIT_MAX || '10', 10),
  code: 'RATE_LIMITED',
  message: 'กรอกรหัสผ่านผิดบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่',
  keyGenerator: (req) => `${req.ip}:${req.params.token || 'share'}`
});

const generalApiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: Number.parseInt(process.env.API_RATE_LIMIT_MAX || '300', 10),
  code: 'RATE_LIMITED',
  message: 'ส่งคำขอถี่เกินไป กรุณารอสักครู่'
});

module.exports = {
  shareVerifyRateLimiter,
  generalApiRateLimiter
};
