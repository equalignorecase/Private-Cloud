'use strict';

const fsp = require('fs/promises');
const bcrypt = require('bcrypt');
const db = require('../config/database');
const { AppError, sendSuccess } = require('../utils/response');
const {
  parsePositiveId,
  parseOptionalExpiresAt,
  isExpired,
  encodeContentDisposition
} = require('../utils/validation');
const { resolveStoragePath, streamFileWithRange } = require('../services/storage.service');
const {
  generateShareToken,
  formatOwnerShare,
  hashSharePassword,
  resolvePublicShare,
  isShareSessionVerified
} = require('../services/share.service');

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });
}

async function listShares(req, res, next) {
  try {
    const fileId = req.query.fileId ? parsePositiveId(req.query.fileId, 'รหัสไฟล์') : null;
    const nowIso = new Date().toISOString();

    const query = db('shares')
      .innerJoin('files', 'shares.file_id', 'files.id')
      .select(
        'shares.*',
        'files.display_name',
        'files.size as file_size',
        'files.extension as file_extension'
      )
      .where('files.status', 'active')
      .andWhere((qb) => {
        qb.whereNull('files.expires_at').orWhere('files.expires_at', '>', nowIso);
      })
      .orderBy('shares.created_at', 'desc');

    if (fileId !== null) {
      query.where('shares.file_id', fileId);
    }

    const rows = await query;
    const shares = rows.map(formatOwnerShare);
    return sendSuccess(res, { shares }, 'ดึงรายการลิงก์แชร์สำเร็จ');
  } catch (err) {
    return next(err);
  }
}

async function createShare(req, res, next) {
  try {
    const fileId = parsePositiveId(req.body.fileId, 'รหัสไฟล์');
    const file = await db('files').where({ id: fileId }).first();
    if (!file || file.status !== 'active' || isExpired(file.expires_at)) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'ไม่พบไฟล์หรือไฟล์หมดอายุแล้ว');
    }

    const passwordHash = await hashSharePassword(req.body.password);
    const expiresAt = parseOptionalExpiresAt(req.body.expiresAt);
    const token = generateShareToken();
    const now = new Date().toISOString();

    const [insertedId] = await db('shares').insert({
      file_id: file.id,
      token,
      password_hash: passwordHash,
      expires_at: expiresAt,
      is_active: true,
      created_at: now,
      updated_at: now
    });

    const created = await db('shares')
      .innerJoin('files', 'shares.file_id', 'files.id')
      .select(
        'shares.*',
        'files.display_name',
        'files.size as file_size',
        'files.extension as file_extension'
      )
      .where('shares.id', insertedId)
      .first();

    return sendSuccess(res, { share: formatOwnerShare(created) }, 'สร้างลิงก์แชร์สำเร็จ', 201);
  } catch (err) {
    return next(err);
  }
}

async function updateShare(req, res, next) {
  try {
    const shareId = parsePositiveId(req.params.id, 'รหัสลิงก์แชร์');
    const existing = await db('shares').where({ id: shareId }).first();
    if (!existing) {
      throw new AppError(404, 'SHARE_NOT_FOUND', 'ไม่พบลิงก์แชร์ที่ต้องการ');
    }

    const updates = {};

    if (req.body.isActive !== undefined) {
      updates.is_active = Boolean(req.body.isActive);
    }

    if (req.body.expiresAt !== undefined) {
      updates.expires_at = parseOptionalExpiresAt(req.body.expiresAt);
    }

    if (req.body.password !== undefined) {
      if (req.body.password === null || req.body.password === '') {
        updates.password_hash = null;
      } else {
        updates.password_hash = await hashSharePassword(req.body.password);
      }
    }

    if (req.body.regenerateToken === true) {
      updates.token = generateShareToken();
      updates.is_active = true;
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError(400, 'NO_CHANGES', 'ไม่มีข้อมูลที่ต้องการแก้ไข');
    }

    updates.updated_at = new Date().toISOString();
    await db('shares').where({ id: shareId }).update(updates);

    const updated = await db('shares')
      .innerJoin('files', 'shares.file_id', 'files.id')
      .select(
        'shares.*',
        'files.display_name',
        'files.size as file_size',
        'files.extension as file_extension'
      )
      .where('shares.id', shareId)
      .first();

    return sendSuccess(res, { share: formatOwnerShare(updated) }, 'อัปเดตลิงก์แชร์สำเร็จ');
  } catch (err) {
    return next(err);
  }
}

async function deleteShare(req, res, next) {
  try {
    const shareId = parsePositiveId(req.params.id, 'รหัสลิงก์แชร์');
    const deletedCount = await db('shares').where({ id: shareId }).del();
    if (!deletedCount) {
      throw new AppError(404, 'SHARE_NOT_FOUND', 'ไม่พบลิงก์แชร์ที่ต้องการ');
    }
    return sendSuccess(res, { deletedShareId: shareId }, 'ยกเลิกลิงก์แชร์เรียบร้อยแล้ว');
  } catch (err) {
    return next(err);
  }
}

async function getPublicShareInfo(req, res, next) {
  try {
    const shareRow = await resolvePublicShare(req.params.token);
    const requiresPassword = Boolean(shareRow.password_hash);
    const isVerified = isShareSessionVerified(req, shareRow);

    if (shareRow.kind === 'note') {
      const text = String(shareRow.content || '');
      const lineCount = text ? text.split(/\r?\n/).length : 0;
      return sendSuccess(
        res,
        {
          kind: 'note',
          title: shareRow.title,
          size: Number(shareRow.size || 0),
          charCount: text.length,
          lineCount,
          expiresAt: shareRow.share_expires_at,
          requiresPassword,
          isVerified,
          content: isVerified ? text : null
        },
        'ดึงข้อมูลข้อความแชร์สำเร็จ'
      );
    }

    return sendSuccess(
      res,
      {
        kind: 'file',
        fileName: shareRow.display_name,
        extension: shareRow.extension,
        size: Number(shareRow.size),
        expiresAt: shareRow.share_expires_at,
        requiresPassword,
        isVerified
      },
      'ดึงข้อมูลไฟล์แชร์สำเร็จ'
    );
  } catch (err) {
    return next(err);
  }
}

async function verifyPublicSharePassword(req, res, next) {
  try {
    const shareRow = await resolvePublicShare(req.params.token);

    if (!shareRow.password_hash) {
      return sendSuccess(
        res,
        {
          isVerified: true,
          content: shareRow.kind === 'note' ? String(shareRow.content || '') : undefined
        },
        'ลิงก์นี้ไม่ต้องใช้รหัสผ่าน'
      );
    }

    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!password) {
      throw new AppError(400, 'PASSWORD_REQUIRED', 'กรุณากรอกรหัสผ่าน');
    }

    const isValid = await bcrypt.compare(password, shareRow.password_hash);
    if (!isValid) {
      throw new AppError(401, 'INVALID_SHARE_PASSWORD', 'รหัสผ่านไม่ถูกต้อง');
    }

    if (!req.session.verifiedShares || typeof req.session.verifiedShares !== 'object') {
      req.session.verifiedShares = {};
    }
    req.session.verifiedShares[shareRow.token] = {
      kind: shareRow.kind,
      shareId: shareRow.share_id,
      updatedAt: shareRow.share_updated_at,
      verifiedAt: Date.now()
    };
    await saveSession(req);

    return sendSuccess(
      res,
      {
        isVerified: true,
        content: shareRow.kind === 'note' ? String(shareRow.content || '') : undefined
      },
      'ยืนยันรหัสผ่านสำเร็จ'
    );
  } catch (err) {
    return next(err);
  }
}

async function downloadPublicShare(req, res, next) {
  try {
    const shareRow = await resolvePublicShare(req.params.token);

    if (!isShareSessionVerified(req, shareRow)) {
      throw new AppError(403, 'PASSWORD_REQUIRED', 'กรุณายืนยันรหัสผ่านก่อนดาวน์โหลด');
    }

    if (shareRow.kind === 'note') {
      const safeTitle = String(shareRow.title || 'note').replace(/[/\\:*?"<>|]/g, '_').trim() || 'note';
      const downloadName = safeTitle.toLowerCase().endsWith('.txt') ? safeTitle : `${safeTitle}.txt`;
      const content = String(shareRow.content || '');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', encodeContentDisposition('attachment', downloadName));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(200).send(content);
    }

    const filePath = resolveStoragePath(shareRow.stored_name);
    let stat;
    try {
      stat = await fsp.stat(filePath);
    } catch {
      throw new AppError(404, 'FILE_MISSING', 'ไม่พบไฟล์ต้นฉบับบนระบบ');
    }

    return streamFileWithRange(req, res, {
      filePath,
      fileSize: stat.size,
      mimeType: 'application/octet-stream',
      contentDisposition: encodeContentDisposition('attachment', shareRow.display_name),
      allowRange: true
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listShares,
  createShare,
  updateShare,
  deleteShare,
  getPublicShareInfo,
  verifyPublicSharePassword,
  downloadPublicShare
};
