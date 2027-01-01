'use strict';

const crypto = require('crypto');
const fsp = require('fs/promises');
const db = require('../config/database');
const config = require('../config/env');
const { AppError, sendSuccess } = require('../utils/response');
const {
  sanitizeName,
  decodeUploadedFilename,
  extractExtension,
  parsePositiveId,
  parseOptionalFolderId,
  parseOptionalExpiresAt,
  isExpired,
  encodeContentDisposition,
  parsePagination
} = require('../utils/validation');
const { inspectFileType, getPreviewKindFromMetadata } = require('../utils/file-type');
const {
  resolveStoragePath,
  safeUnlink,
  moveTempToStorage,
  ensureDiskSpaceAvailable,
  streamFileWithRange
} = require('../services/storage.service');
const { getBreadcrumb } = require('./folder.controller');

function formatFileRow(row, activeShareMap) {
  const shareInfo = activeShareMap ? activeShareMap.get(row.id) || null : null;
  return {
    id: row.id,
    folderId: row.folder_id,
    folderName: row.folder_name || null,
    originalName: row.original_name,
    displayName: row.display_name,
    mimeType: row.mime_type,
    extension: row.extension,
    size: Number(row.size),
    status: row.status,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    previewKind: getPreviewKindFromMetadata(row.mime_type, row.extension),
    isShared: Boolean(shareInfo),
    activeShare: shareInfo
  };
}

async function getActiveShareMap(fileIds) {
  const map = new Map();
  if (!fileIds || fileIds.length === 0) return map;
  const nowIso = new Date().toISOString();

  const shares = await db('shares')
    .select('id', 'file_id', 'token', 'password_hash', 'expires_at', 'is_active', 'created_at')
    .whereIn('file_id', fileIds)
    .andWhere('is_active', true)
    .andWhere((qb) => {
      qb.whereNull('expires_at').orWhere('expires_at', '>', nowIso);
    })
    .orderBy('created_at', 'desc');

  for (const s of shares) {
    if (!map.has(s.file_id)) {
      map.set(s.file_id, {
        id: s.id,
        token: s.token,
        hasPassword: Boolean(s.password_hash),
        expiresAt: s.expires_at,
        isActive: Boolean(s.is_active),
        createdAt: s.created_at
      });
    }
  }
  return map;
}

async function getActiveFileOrThrow(fileId) {
  const file = await db('files').where({ id: fileId }).first();
  if (!file || file.status !== 'active' || isExpired(file.expires_at)) {
    throw new AppError(404, 'FILE_NOT_FOUND', 'ไม่พบไฟล์หรือไฟล์หมดอายุแล้ว');
  }
  return file;
}

async function listFiles(req, res, next) {
  try {
    const view = req.query.view || 'folder'; // folder | recent | shared
    const sortByInput = req.query.sortBy || 'created_at';
    const sortOrder = req.query.sortOrder === 'asc' ? 'asc' : 'desc';
    const { page, limit, offset } = parsePagination(req.query, 50, 200);
    const nowIso = new Date().toISOString();

    const sortColumns = {
      name: 'files.display_name',
      size: 'files.size',
      created_at: 'files.created_at'
    };
    const sortCol = sortColumns[sortByInput] || 'files.created_at';

    const baseQuery = db('files')
      .leftJoin('folders', 'files.folder_id', 'folders.id')
      .where('files.status', 'active')
      .andWhere((qb) => {
        qb.whereNull('files.expires_at').orWhere('files.expires_at', '>', nowIso);
      });

    let currentFolderId = null;
    let breadcrumb = [];

    if (view === 'shared') {
      baseQuery.whereExists(function shareExists() {
        this.select(db.raw('1'))
          .from('shares')
          .whereRaw('shares.file_id = files.id')
          .andWhere('shares.is_active', true)
          .andWhere((qb) => {
            qb.whereNull('shares.expires_at').orWhere('shares.expires_at', '>', nowIso);
          });
      });
    } else if (view === 'recent') {
      // All active files across folders sorted by newest (or user-selected sort)
    } else {
      currentFolderId = parseOptionalFolderId(req.query.folderId);
      if (currentFolderId !== null) {
        const folderExists = await db('folders').where({ id: currentFolderId }).first();
        if (!folderExists) {
          throw new AppError(404, 'FOLDER_NOT_FOUND', 'ไม่พบโฟลเดอร์ที่ต้องการ');
        }
        baseQuery.where('files.folder_id', currentFolderId);
        breadcrumb = await getBreadcrumb(currentFolderId);
      } else {
        baseQuery.whereNull('files.folder_id');
      }
    }

    const [{ total }] = await baseQuery.clone().count({ total: 'files.id' });
    const rows = await baseQuery
      .clone()
      .select('files.*', 'folders.name as folder_name')
      .orderBy(sortCol, sortOrder)
      .orderBy('files.id', 'desc')
      .limit(limit)
      .offset(offset);

    const shareMap = await getActiveShareMap(rows.map((r) => r.id));
    const files = rows.map((row) => formatFileRow(row, shareMap));

    return sendSuccess(
      res,
      {
        files,
        currentFolderId,
        breadcrumb,
        view
      },
      'ดึงรายการไฟล์สำเร็จ',
      200,
      {
        page,
        limit,
        total: Number(total || 0),
        totalPages: Math.max(1, Math.ceil(Number(total || 0) / limit))
      }
    );
  } catch (err) {
    return next(err);
  }
}

async function uploadFiles(req, res, next) {
  const uploadedFiles = [
    ...((req.files && req.files.file) || []),
    ...((req.files && req.files.files) || [])
  ];

  const createdStoredPaths = [];
  const insertedFileIds = [];

  try {
    if (uploadedFiles.length === 0) {
      throw new AppError(400, 'NO_FILE', 'กรุณาเลือกไฟล์ที่ต้องการอัปโหลด');
    }

    const folderId = parseOptionalFolderId(req.body.folderId);
    if (folderId !== null) {
      const folder = await db('folders').where({ id: folderId }).first();
      if (!folder) {
        throw new AppError(404, 'FOLDER_NOT_FOUND', 'ไม่พบโฟลเดอร์ปลายทาง');
      }
    }

    const expiresAt = parseOptionalExpiresAt(req.body.expiresAt);
    await ensureDiskSpaceAvailable(0);

    const savedRecords = [];

    for (const item of uploadedFiles) {
      if (item.size > config.maxFileSize) {
        throw new AppError(413, 'FILE_TOO_LARGE', 'ไฟล์มีขนาดใหญ่เกินกว่าที่ระบบกำหนด (สูงสุด 1 GB ต่อไฟล์)');
      }

      const decodedName = decodeUploadedFilename(item.originalname);
      const safeDisplayName = sanitizeName(decodedName, 'ชื่อไฟล์', 255);
      const extension = extractExtension(safeDisplayName);
      const storedName = crypto.randomUUID();

      // Inspect real file content rather than trusting client MIME type
      const { mimeType } = await inspectFileType(item.path, extension);
      const finalPath = await moveTempToStorage(item.path, storedName);
      createdStoredPaths.push(finalPath);

      const now = new Date().toISOString();
      const [insertedId] = await db('files').insert({
        folder_id: folderId,
        original_name: safeDisplayName,
        display_name: safeDisplayName,
        stored_name: storedName,
        mime_type: mimeType,
        extension,
        size: item.size,
        status: 'active',
        expires_at: expiresAt,
        created_at: now,
        updated_at: now
      });
      insertedFileIds.push(insertedId);

      const inserted = await db('files').where({ id: insertedId }).first();
      savedRecords.push(formatFileRow(inserted, null));
    }

    req._uploadCommitted = true;

    return sendSuccess(
      res,
      {
        file: savedRecords[0],
        files: savedRecords
      },
      'อัปโหลดไฟล์สำเร็จ',
      201
    );
  } catch (err) {
    // Roll back any DB rows and remove any temp/stored files on failure
    if (insertedFileIds.length > 0) {
      await db('files').whereIn('id', insertedFileIds).del().catch(() => {});
    }
    for (const item of uploadedFiles) {
      await safeUnlink(item.path).catch(() => {});
    }
    for (const storedPath of createdStoredPaths) {
      await safeUnlink(storedPath).catch(() => {});
    }
    return next(err);
  }
}

async function getFile(req, res, next) {
  try {
    const fileId = parsePositiveId(req.params.id, 'รหัสไฟล์');
    const file = await getActiveFileOrThrow(fileId);
    const shareMap = await getActiveShareMap([file.id]);
    return sendSuccess(res, { file: formatFileRow(file, shareMap) }, 'ดึงข้อมูลไฟล์สำเร็จ');
  } catch (err) {
    return next(err);
  }
}

async function updateFile(req, res, next) {
  try {
    const fileId = parsePositiveId(req.params.id, 'รหัสไฟล์');
    const existing = await getActiveFileOrThrow(fileId);

    const updates = {};

    if (req.body.displayName !== undefined) {
      const nextName = sanitizeName(req.body.displayName, 'ชื่อไฟล์', 255);
      updates.display_name = nextName;
      updates.extension = extractExtension(nextName);
    }

    if (req.body.folderId !== undefined) {
      const targetFolderId = parseOptionalFolderId(req.body.folderId);
      if (targetFolderId !== null) {
        const folder = await db('folders').where({ id: targetFolderId }).first();
        if (!folder) {
          throw new AppError(404, 'FOLDER_NOT_FOUND', 'ไม่พบโฟลเดอร์ปลายทาง');
        }
      }
      updates.folder_id = targetFolderId;
    }

    if (req.body.expiresAt !== undefined) {
      updates.expires_at = parseOptionalExpiresAt(req.body.expiresAt);
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError(400, 'NO_CHANGES', 'ไม่มีข้อมูลที่ต้องการแก้ไข');
    }

    updates.updated_at = new Date().toISOString();
    await db('files').where({ id: existing.id }).update(updates);

    const updated = await db('files').where({ id: existing.id }).first();
    const shareMap = await getActiveShareMap([updated.id]);
    return sendSuccess(res, { file: formatFileRow(updated, shareMap) }, 'อัปเดตข้อมูลไฟล์สำเร็จ');
  } catch (err) {
    return next(err);
  }
}

async function deleteFile(req, res, next) {
  try {
    const fileId = parsePositiveId(req.params.id, 'รหัสไฟล์');
    const existing = await db('files').where({ id: fileId }).first();
    if (!existing) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'ไม่พบไฟล์ที่ต้องการ');
    }

    await db.transaction(async (trx) => {
      await trx('shares').where({ file_id: fileId }).del();
      await trx('files').where({ id: fileId }).del();
    });

    const targetPath = resolveStoragePath(existing.stored_name);
    await safeUnlink(targetPath);

    return sendSuccess(res, { deletedFileId: fileId }, 'ลบไฟล์เรียบร้อยแล้ว');
  } catch (err) {
    return next(err);
  }
}

async function downloadFile(req, res, next) {
  try {
    const fileId = parsePositiveId(req.params.id, 'รหัสไฟล์');
    const file = await getActiveFileOrThrow(fileId);
    const filePath = resolveStoragePath(file.stored_name);

    let stat;
    try {
      stat = await fsp.stat(filePath);
    } catch {
      throw new AppError(404, 'FILE_MISSING', 'ไม่พบไฟล์ต้นฉบับบนพื้นที่จัดเก็บ');
    }

    return streamFileWithRange(req, res, {
      filePath,
      fileSize: stat.size,
      mimeType: 'application/octet-stream',
      contentDisposition: encodeContentDisposition('attachment', file.display_name),
      allowRange: true
    });
  } catch (err) {
    return next(err);
  }
}

async function previewFile(req, res, next) {
  try {
    const fileId = parsePositiveId(req.params.id, 'รหัสไฟล์');
    const file = await getActiveFileOrThrow(fileId);
    const filePath = resolveStoragePath(file.stored_name);

    let stat;
    try {
      stat = await fsp.stat(filePath);
    } catch {
      throw new AppError(404, 'FILE_MISSING', 'ไม่พบไฟล์ต้นฉบับบนพื้นที่จัดเก็บ');
    }

    const previewKind = getPreviewKindFromMetadata(file.mime_type, file.extension);

    // Never serve unsafe/active files (HTML, SVG, JS, unknown) inline
    if (previewKind === 'none') {
      return streamFileWithRange(req, res, {
        filePath,
        fileSize: stat.size,
        mimeType: 'application/octet-stream',
        contentDisposition: encodeContentDisposition('attachment', file.display_name),
        allowRange: true
      });
    }

    if (previewKind === 'text') {
      const bytesToRead = Math.min(stat.size, config.textPreviewMaxBytes);
      const handle = await fsp.open(filePath, 'r');
      let textContent = '';
      try {
        const buffer = Buffer.alloc(bytesToRead);
        const { bytesRead } = await handle.read(buffer, 0, bytesToRead, 0);
        textContent = buffer.subarray(0, bytesRead).toString('utf8');
      } finally {
        await handle.close();
      }

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', encodeContentDisposition('inline', file.display_name));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('X-Preview-Truncated', stat.size > config.textPreviewMaxBytes ? 'true' : 'false');
      return res.status(200).send(textContent);
    }

    const inlineCsp =
      previewKind === 'pdf'
        ? "default-src 'none'; object-src 'self'; frame-ancestors 'self'"
        : "default-src 'none'; img-src 'self'; media-src 'self'; frame-ancestors 'self'";

    return streamFileWithRange(req, res, {
      filePath,
      fileSize: stat.size,
      mimeType: file.mime_type,
      contentDisposition: encodeContentDisposition('inline', file.display_name),
      allowRange: previewKind === 'video' || previewKind === 'audio' || previewKind === 'pdf',
      extraHeaders: {
        'Content-Security-Policy': inlineCsp
      }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  formatFileRow,
  getActiveShareMap,
  listFiles,
  uploadFiles,
  getFile,
  updateFile,
  deleteFile,
  downloadFile,
  previewFile
};
