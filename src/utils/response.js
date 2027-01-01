'use strict';

class AppError extends Error {
  constructor(statusCode, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function sendSuccess(res, data = null, message = 'ดำเนินการสำเร็จ', statusCode = 200, meta = undefined) {
  const payload = {
    success: true,
    message,
    data
  };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

function sendError(res, statusCode, code, message, details = undefined) {
  const errorObj = { code, message };
  if (details !== undefined) {
    errorObj.details = details;
  }
  return res.status(statusCode).json({
    success: false,
    error: errorObj
  });
}

module.exports = {
  AppError,
  sendSuccess,
  sendError
};
