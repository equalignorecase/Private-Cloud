'use strict';

const crypto = require('crypto');
const { sendError } = require('../utils/response');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function ensureCsrfToken(req) {
  if (!req.session) {
    throw new Error('Session middleware must be registered before CSRF middleware');
  }
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const sessionToken = req.session && req.session.csrfToken;
  const headerToken = req.get('x-csrf-token');

  if (!sessionToken || !headerToken || typeof headerToken !== 'string') {
    return sendError(res, 403, 'CSRF_INVALID', 'โทเค็นความปลอดภัย (CSRF) ไม่ถูกต้อง กรุณารีเฟรชหน้าเว็บ');
  }

  const expectedBuf = Buffer.from(sessionToken, 'utf8');
  const receivedBuf = Buffer.from(headerToken, 'utf8');

  if (expectedBuf.length !== receivedBuf.length || !crypto.timingSafeEqual(expectedBuf, receivedBuf)) {
    return sendError(res, 403, 'CSRF_INVALID', 'โทเค็นความปลอดภัย (CSRF) ไม่ถูกต้อง กรุณารีเฟรชหน้าเว็บ');
  }

  return next();
}

module.exports = {
  ensureCsrfToken,
  csrfProtection
};
