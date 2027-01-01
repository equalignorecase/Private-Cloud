'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const config = require('../config/env');
const { AppError } = require('../utils/response');

const SAFE_STORED_NAME_RE = /^[a-zA-Z0-9._-]+$/;
const MIN_FREE_DISK_RESERVE_BYTES = 50 * 1024 * 1024; // 50 MB reserve

function resolveSafeChildPath(baseDir, filename) {
  if (typeof filename !== 'string' || !SAFE_STORED_NAME_RE.test(filename) || filename.includes('..')) {
    throw new AppError(400, 'INVALID_PATH', 'เส้นทางไฟล์ไม่ถูกต้อง');
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, filename);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new AppError(400, 'INVALID_PATH', 'ไม่อนุญาตให้เข้าถึงเส้นทางนอกพื้นที่จัดเก็บ');
  }
  return resolvedTarget;
}

function resolveStoragePath(storedName) {
  return resolveSafeChildPath(config.storagePath, storedName);
}

function resolveTempPath(tempName) {
  return resolveSafeChildPath(config.tempPath, tempName);
}

async function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    await fsp.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw err;
    }
  }
}

async function moveTempToStorage(tempFilePath, storedName) {
  const destinationPath = resolveStoragePath(storedName);
  try {
    await fsp.rename(tempFilePath, destinationPath);
  } catch (err) {
    if (err.code !== 'EXDEV') {
      throw err;
    }
    await new Promise((resolve, reject) => {
      const readStream = fs.createReadStream(tempFilePath);
      const writeStream = fs.createWriteStream(destinationPath);
      readStream.on('error', reject);
      writeStream.on('error', reject);
      writeStream.on('finish', resolve);
      readStream.pipe(writeStream);
    });
    await safeUnlink(tempFilePath);
  }
  return destinationPath;
}

async function getDiskSpace() {
  const stats = await fsp.statfs(config.storagePath);
  const blockSize = Number(stats.bsize);
  const totalBytes = Number(stats.blocks) * blockSize;
  const freeBytes = Number(stats.bavail) * blockSize;
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const usedPercent = totalBytes > 0 ? Number(((usedBytes / totalBytes) * 100).toFixed(2)) : 0;

  return {
    totalBytes,
    freeBytes,
    usedBytes,
    usedPercent
  };
}

async function ensureDiskSpaceAvailable(requiredBytes = 0) {
  const disk = await getDiskSpace();
  const needed = Math.max(0, Number(requiredBytes) || 0) + MIN_FREE_DISK_RESERVE_BYTES;
  if (disk.freeBytes < needed) {
    throw new AppError(
      507,
      'INSUFFICIENT_STORAGE',
      'พื้นที่ว่างบนดิสก์ไม่เพียงพอสำหรับการอัปโหลดไฟล์นี้'
    );
  }
  return disk;
}

async function getStorageSummary(db) {
  const nowIso = new Date().toISOString();
  const [agg] = await db('files')
    .where('status', 'active')
    .andWhere((qb) => {
      qb.whereNull('expires_at').orWhere('expires_at', '>', nowIso);
    })
    .count({ totalFiles: 'id' })
    .sum({ totalStoredBytes: 'size' });

  const disk = await getDiskSpace();
  const totalFiles = Number(agg && agg.totalFiles ? agg.totalFiles : 0);
  const totalStoredBytes = Number(agg && agg.totalStoredBytes ? agg.totalStoredBytes : 0);

  const isLowSpace = disk.usedPercent >= 85 || disk.freeBytes < 1024 * 1024 * 1024;
  const isCriticalSpace = disk.usedPercent >= 95 || disk.freeBytes < 256 * 1024 * 1024;

  return {
    totalFiles,
    totalStoredBytes,
    diskTotalBytes: disk.totalBytes,
    diskUsedBytes: disk.usedBytes,
    diskFreeBytes: disk.freeBytes,
    diskUsedPercent: disk.usedPercent,
    isLowSpace,
    isCriticalSpace,
    maxFileSize: config.maxFileSize
  };
}

async function cleanupOrphanTempFiles(maxAgeMs = 60 * 60 * 1000) {
  let removed = 0;
  try {
    const entries = await fsp.readdir(config.tempPath);
    const now = Date.now();
    for (const entry of entries) {
      if (entry === '.gitkeep') continue;
      const fullPath = path.join(config.tempPath, entry);
      try {
        const stat = await fsp.stat(fullPath);
        if (stat.isFile() && now - stat.mtimeMs >= maxAgeMs) {
          await safeUnlink(fullPath);
          removed += 1;
        }
      } catch {
        // Ignore racing deletions
      }
    }
  } catch {
    // Ignore directory read error
  }
  return removed;
}

function streamFileWithRange(req, res, { filePath, fileSize, mimeType, contentDisposition, allowRange = true, extraHeaders = {} }) {
  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', contentDisposition);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');

  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value);
  }

  if (allowRange) {
    res.setHeader('Accept-Ranges', 'bytes');
  }

  const rangeHeader = allowRange ? req.headers.range : null;

  if (rangeHeader && fileSize > 0) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      res.setHeader('Content-Range', `bytes */${fileSize}`);
      res.status(416).end();
      return;
    }

    let start = match[1] === '' ? null : Number.parseInt(match[1], 10);
    let end = match[2] === '' ? null : Number.parseInt(match[2], 10);

    if (start === null && end !== null) {
      // Suffix range: bytes=-500
      start = Math.max(0, fileSize - end);
      end = fileSize - 1;
    } else {
      if (start === null) start = 0;
      if (end === null || end >= fileSize) end = fileSize - 1;
    }

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize || start < 0) {
      res.setHeader('Content-Range', `bytes */${fileSize}`);
      res.status(416).end();
      return;
    }

    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', String(chunkSize));

    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.destroy();
      }
    });
    res.on('close', () => {
      if (!stream.destroyed) stream.destroy();
    });
    stream.pipe(res);
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', String(fileSize));

  if (fileSize === 0) {
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).end();
    } else {
      res.destroy();
    }
  });
  res.on('close', () => {
    if (!stream.destroyed) stream.destroy();
  });
  stream.pipe(res);
}

module.exports = {
  resolveStoragePath,
  resolveTempPath,
  safeUnlink,
  moveTempToStorage,
  getDiskSpace,
  ensureDiskSpaceAvailable,
  getStorageSummary,
  cleanupOrphanTempFiles,
  streamFileWithRange
};
