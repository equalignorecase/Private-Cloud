'use strict';

const crypto = require('crypto');
const bcrypt = require('bcrypt');
const db = require('../config/database');
const config = require('../config/env');
const { AppError } = require('../utils/response');
const { isExpired } = require('../utils/validation');

const BCRYPT_ROUNDS = 12;
const TOKEN_REGEX = /^[A-Za-z0-9_-]{24,128}$/;

function generateShareToken() {
  // 24 random bytes => 192 bits of entropy (32 base64url chars)
  return crypto.randomBytes(24).toString('base64url');
}

function formatOwnerShare(row) {
  const expired = isExpired(row.expires_at);
  let status = 'active';
  if (!row.is_active) {
    status = 'disabled';
  } else if (expired) {
    status = 'expired';
  }

  return {
    id: row.id,
    fileId: row.file_id,
    fileName: row.display_name || undefined,
    fileSize: row.file_size !== undefined ? Number(row.file_size) : undefined,
    fileExtension: row.file_extension !== undefined ? row.file_extension : undefined,
    token: row.token,
    sharePath: `/s/${row.token}`,
    shareUrl: `${config.appUrl}/s/${row.token}`,
    hasPassword: Boolean(row.password_hash),
    expiresAt: row.expires_at,
    isActive: Boolean(row.is_active),
    status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function hashSharePassword(rawPassword) {
  if (rawPassword === undefined || rawPassword === null || rawPassword === '') {
    return null;
  }
  if (typeof rawPassword !== 'string' || rawPassword.length < 4 || rawPassword.length > 128) {
    throw new AppError(400, 'INVALID_PASSWORD', 'รหัสผ่านสำหรับลิงก์แชร์ต้องมีความยาว 4-128 ตัวอักษร');
  }
  return bcrypt.hash(rawPassword, BCRYPT_ROUNDS);
}

async function resolvePublicShare(token) {
  if (typeof token !== 'string' || !TOKEN_REGEX.test(token)) {
    throw new AppError(404, 'SHARE_NOT_FOUND', 'ไม่พบลิงก์แชร์ที่ต้องการ');
  }

  const fileRow = await db('shares')
    .leftJoin('files', 'shares.file_id', 'files.id')
    .select(
      'shares.id as share_id',
      'shares.file_id',
      'shares.token',
      'shares.password_hash',
      'shares.expires_at as share_expires_at',
      'shares.is_active',
      'shares.updated_at as share_updated_at',
      'files.id as existing_file_id',
      'files.display_name',
      'files.stored_name',
      'files.extension',
      'files.size',
      'files.status as file_status',
      'files.expires_at as file_expires_at'
    )
    .where('shares.token', token)
    .first();

  if (fileRow) {
    if (!fileRow.existing_file_id || fileRow.file_status !== 'active' || isExpired(fileRow.file_expires_at)) {
      throw new AppError(404, 'FILE_UNAVAILABLE', 'ไฟล์นี้ถูกลบหรือหมดอายุแล้ว');
    }
    if (!fileRow.is_active) {
      throw new AppError(410, 'SHARE_REVOKED', 'ลิงก์แชร์นี้ถูกปิดใช้งานหรือยกเลิกแล้ว');
    }
    if (isExpired(fileRow.share_expires_at)) {
      throw new AppError(410, 'SHARE_EXPIRED', 'ลิงก์แชร์นี้หมดอายุแล้ว');
    }
    return { kind: 'file', ...fileRow };
  }

  const noteRow = await db('note_shares')
    .leftJoin('notes', 'note_shares.note_id', 'notes.id')
    .select(
      'note_shares.id as share_id',
      'note_shares.note_id',
      'note_shares.token',
      'note_shares.password_hash',
      'note_shares.expires_at as share_expires_at',
      'note_shares.is_active',
      'note_shares.updated_at as share_updated_at',
      'notes.id as existing_note_id',
      'notes.title',
      'notes.content',
      'notes.size',
      'notes.expires_at as note_expires_at'
    )
    .where('note_shares.token', token)
    .first();

  if (!noteRow) {
    throw new AppError(404, 'SHARE_NOT_FOUND', 'ไม่พบลิงก์แชร์ที่ต้องการ');
  }

  if (!noteRow.existing_note_id || isExpired(noteRow.note_expires_at)) {
    throw new AppError(404, 'NOTE_UNAVAILABLE', 'ข้อความนี้ถูกลบหรือหมดอายุแล้ว');
  }

  if (!noteRow.is_active) {
    throw new AppError(410, 'SHARE_REVOKED', 'ลิงก์แชร์นี้ถูกปิดใช้งานหรือยกเลิกแล้ว');
  }

  if (isExpired(noteRow.share_expires_at)) {
    throw new AppError(410, 'SHARE_EXPIRED', 'ลิงก์แชร์นี้หมดอายุแล้ว');
  }

  return { kind: 'note', ...noteRow };
}

function isShareSessionVerified(req, shareRow) {
  if (!shareRow.password_hash) return true;
  const verifiedMap = req.session && req.session.verifiedShares;
  if (!verifiedMap || typeof verifiedMap !== 'object') return false;
  const grant = verifiedMap[shareRow.token];
  if (!grant) return false;
  const kindMatches = !grant.kind || grant.kind === shareRow.kind;
  return kindMatches && grant.shareId === shareRow.share_id && grant.updatedAt === shareRow.share_updated_at;
}

module.exports = {
  generateShareToken,
  formatOwnerShare,
  hashSharePassword,
  resolvePublicShare,
  isShareSessionVerified
};
