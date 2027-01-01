'use strict';

const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const config = require('../config/env');
const { AppError } = require('../utils/response');
const { ensureDiskSpaceAvailable, safeUnlink } = require('../services/storage.service');

const MULTIPART_OVERHEAD_BYTES = 16 * 1024 * 1024; // 16 MB multipart framing headroom

async function preCheckUploadRequest(req, res, next) {
  try {
    const contentLengthHeader = req.get('content-length');
    const contentLength = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : 0;

    if (Number.isFinite(contentLength) && contentLength > 0) {
      if (contentLength > config.maxFileSize + MULTIPART_OVERHEAD_BYTES) {
        throw new AppError(
          413,
          'FILE_TOO_LARGE',
          'ไฟล์มีขนาดใหญ่เกินกว่าที่ระบบกำหนด (สูงสุด 1 GB ต่อไฟล์)'
        );
      }
      await ensureDiskSpaceAvailable(contentLength);
    } else {
      await ensureDiskSpaceAvailable(0);
    }

    req._tempUploadPaths = [];

    // Ensure incomplete/aborted uploads never leave orphan files in data/temp
    const cleanupAborted = () => {
      if (req._uploadCommitted) return;
      const paths = req._tempUploadPaths || [];
      for (const tempPath of paths) {
        safeUnlink(tempPath).catch(() => {});
      }
    };

    req.on('aborted', cleanupAborted);
    res.on('close', () => {
      if (!res.writableEnded && !req._uploadCommitted) {
        cleanupAborted();
      }
    });

    return next();
  } catch (err) {
    return next(err);
  }
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, config.tempPath);
  },
  filename: (req, file, cb) => {
    const tempName = `upload-${crypto.randomUUID()}.part`;
    const fullPath = path.join(config.tempPath, tempName);
    if (!req._tempUploadPaths) req._tempUploadPaths = [];
    req._tempUploadPaths.push(fullPath);
    cb(null, tempName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: config.maxFileSize,
    files: 20
  }
});

const handleFileUploadMiddleware = [
  preCheckUploadRequest,
  (req, res, next) => {
    const multerHandler = upload.fields([
      { name: 'file', maxCount: 1 },
      { name: 'files', maxCount: 20 }
    ]);

    multerHandler(req, res, async (err) => {
      if (err) {
        const paths = req._tempUploadPaths || [];
        for (const tempPath of paths) {
          await safeUnlink(tempPath).catch(() => {});
        }
        return next(err);
      }
      return next();
    });
  }
];

module.exports = {
  handleFileUploadMiddleware
};
