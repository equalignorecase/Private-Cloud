'use strict';

const path = require('path');
const { AppError } = require('./response');

const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/g;
const PATH_SEP_RE = /[/\\]/g;

function sanitizeName(rawName, fieldLabel = 'ชื่อ', maxLength = 255) {
  if (typeof rawName !== 'string') {
    throw new AppError(400, 'INVALID_INPUT', `${fieldLabel}ไม่ถูกต้อง`);
  }

  let cleaned = rawName.replace(CONTROL_CHARS_RE, '').replace(PATH_SEP_RE, '_').trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new AppError(400, 'INVALID_INPUT', `${fieldLabel}ต้องไม่เป็นค่าว่างหรือไม่ถูกต้อง`);
  }

  if (cleaned.length > maxLength) {
    const ext = path.extname(cleaned);
    if (ext && ext.length < 30) {
      const base = cleaned.slice(0, maxLength - ext.length);
      cleaned = `${base}${ext}`;
    } else {
      cleaned = cleaned.slice(0, maxLength);
    }
  }

  return cleaned;
}

function decodeUploadedFilename(rawName) {
  if (typeof rawName !== 'string') return 'unnamed';
  // Multer decodes multipart header filenames as latin1; recover UTF-8 for Thai/Unicode names
  try {
    const utf8 = Buffer.from(rawName, 'latin1').toString('utf8');
    // If decoding produced replacement chars, keep original
    if (!utf8.includes('\uFFFD')) {
      return utf8;
    }
  } catch {
    // Fallback to rawName
  }
  return rawName;
}

function extractExtension(filename) {
  const ext = path.extname(filename || '').toLowerCase().replace(/^\./, '');
  if (!ext || ext.length > 30 || !/^[a-z0-9]+$/i.test(ext)) {
    return '';
  }
  return ext;
}

function parsePositiveId(value, fieldLabel = 'รหัสอ้างอิง') {
  if (value === null || value === undefined || value === '') {
    throw new AppError(400, 'INVALID_ID', `${fieldLabel}ไม่ถูกต้อง`);
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) {
    throw new AppError(400, 'INVALID_ID', `${fieldLabel}ไม่ถูกต้อง`);
  }
  const num = Number.parseInt(str, 10);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new AppError(400, 'INVALID_ID', `${fieldLabel}ไม่ถูกต้อง`);
  }
  return num;
}

function parseOptionalFolderId(value) {
  if (value === undefined || value === null || value === '' || value === 'root' || value === 'null') {
    return null;
  }
  return parsePositiveId(value, 'รหัสโฟลเดอร์');
}

function parseOptionalExpiresAt(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, 'INVALID_DATE', 'รูปแบบวันหมดอายุไม่ถูกต้อง');
  }
  if (date.getTime() <= Date.now()) {
    throw new AppError(400, 'INVALID_DATE', 'วันหมดอายุต้องเป็นเวลาในอนาคต');
  }
  return date.toISOString();
}

function isExpired(expiresAt) {
  if (!expiresAt) return false;
  const ts = new Date(expiresAt).getTime();
  if (Number.isNaN(ts)) return false;
  return ts <= Date.now();
}

function escapeLike(str) {
  return String(str).replace(/[\\%_]/g, '\\$&');
}

function encodeContentDisposition(dispositionType, filename) {
  const safeType = dispositionType === 'inline' ? 'inline' : 'attachment';
  const cleanName = String(filename || 'download').replace(/[\r\n"]/g, '_');
  const asciiFallback = cleanName.replace(/[^\x20-\x7E]/g, '_') || 'download';
  const encodedUtf8 = encodeURIComponent(cleanName)
    .replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${safeType}; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`;
}

function parsePagination(query, defaultLimit = 50, maxLimit = 200) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const rawLimit = Number.parseInt(query.limit, 10) || defaultLimit;
  const limit = Math.min(maxLimit, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

module.exports = {
  sanitizeName,
  decodeUploadedFilename,
  extractExtension,
  parsePositiveId,
  parseOptionalFolderId,
  parseOptionalExpiresAt,
  isExpired,
  escapeLike,
  encodeContentDisposition,
  parsePagination
};
