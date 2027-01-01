'use strict';

const db = require('../config/database');
const { sendSuccess } = require('../utils/response');
const { getStorageSummary } = require('../services/storage.service');

async function getStorageInfo(req, res, next) {
  try {
    const info = await getStorageSummary(db);
    return sendSuccess(res, info, 'ดึงข้อมูลพื้นที่จัดเก็บสำเร็จ');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getStorageInfo
};
