'use strict';

const express = require('express');
const config = require('../config/env');
const { ensureCsrfToken } = require('../middleware/csrf');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });
}

router.get('/csrf', async (req, res, next) => {
  try {
    const csrfToken = ensureCsrfToken(req);
    await saveSession(req);
    return sendSuccess(res, { csrfToken }, 'สร้างโทเค็นความปลอดภัยสำเร็จ');
  } catch (err) {
    return next(err);
  }
});

router.get('/config', (req, res) => {
  return sendSuccess(
    res,
    {
      limits: {
        maxFileSize: config.maxFileSize,
        maxConcurrentUploads: config.maxConcurrentUploads
      }
    },
    'ดึงข้อมูลระบบสำเร็จ'
  );
});

module.exports = router;
