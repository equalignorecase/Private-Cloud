'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

require('dotenv').config();

function parsePositiveInt(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid environment variable ${name}: must be a positive integer`);
  }
  return parsed;
}

function loadConfig() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const isTest = nodeEnv === 'test';

  let sessionSecret = process.env.SESSION_SECRET || '';
  if (!sessionSecret) {
    if (isProduction) {
      throw new Error('SESSION_SECRET is required in production environment');
    }
    sessionSecret = crypto.randomBytes(32).toString('hex');
  } else if (isProduction && sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters in production');
  }

  const port = parsePositiveInt(process.env.PORT, 3000, 'PORT');
  const host = process.env.HOST || '127.0.0.1';
  const appUrl = (process.env.APP_URL || `http://localhost:${port}`).replace(/\/+$/, '');
  const databasePath = path.resolve(process.cwd(), process.env.DATABASE_PATH || './data/private-cloud.sqlite');
  const storagePath = path.resolve(process.cwd(), process.env.STORAGE_PATH || './data/storage');
  const tempPath = path.resolve(process.cwd(), process.env.TEMP_PATH || './data/temp');
  const maxFileSize = parsePositiveInt(process.env.MAX_FILE_SIZE, 1073741824, 'MAX_FILE_SIZE');
  const maxConcurrentUploads = parsePositiveInt(process.env.MAX_CONCURRENT_UPLOADS, 3, 'MAX_CONCURRENT_UPLOADS');
  const cleanupCron = process.env.CLEANUP_CRON || '*/5 * * * *';
  const trustProxy = process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1';
  const cookieSecure = process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === 'true'
    : appUrl.startsWith('https://');

  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  fs.mkdirSync(storagePath, { recursive: true });
  fs.mkdirSync(tempPath, { recursive: true });

  return {
    nodeEnv,
    isProduction,
    isTest,
    port,
    host,
    appUrl,
    sessionSecret,
    databasePath,
    storagePath,
    tempPath,
    maxFileSize,
    maxConcurrentUploads,
    cleanupCron,
    trustProxy,
    cookieSecure,
    textPreviewMaxBytes: 512 * 1024, // 512 KB limit for plain text previews
    sessionMaxAgeMs: 7 * 24 * 60 * 60 * 1000 // 7 days
  };
}

module.exports = loadConfig();
