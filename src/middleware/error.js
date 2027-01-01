'use strict';

const multer = require('multer');
const config = require('../config/env');
const { AppError, sendError } = require('../utils/response');

function notFoundHandler(req, res) {
  if (req.path.startsWith('/api/')) {
    return sendError(res, 404, 'NOT_FOUND', 'ไม่พบเส้นทาง API ที่ร้องขอ');
  }
  return res.status(404).type('text/plain; charset=utf-8').send('ไม่พบหน้าที่ต้องการ (404)');
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(
        res,
        413,
        'FILE_TOO_LARGE',
        'ไฟล์มีขนาดใหญ่เกินกว่าที่ระบบกำหนด (สูงสุด 1 GB ต่อไฟล์)'
      );
    }
    return sendError(res, 400, 'UPLOAD_ERROR', 'ไม่สามารถอัปโหลดไฟล์ได้ กรุณาตรวจสอบคำขอ');
  }

  if (err && err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'INVALID_JSON', 'รูปแบบข้อมูล JSON ไม่ถูกต้อง');
  }

  // Log safe message without leaking secrets or tokens
  if (!config.isTest) {
    console.error(`[ERROR] ${req.method} ${req.path} ->`, err && err.message ? err.message : 'Unknown error');
  }

  const message = config.isProduction
    ? 'เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง'
    : (err && err.message) || 'เกิดข้อผิดพลาดภายในระบบ';

  return sendError(res, 500, 'INTERNAL_ERROR', message);
}

module.exports = {
  notFoundHandler,
  errorHandler
};
