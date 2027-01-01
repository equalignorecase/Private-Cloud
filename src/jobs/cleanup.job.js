'use strict';

const cron = require('node-cron');
const db = require('../config/database');
const config = require('../config/env');
const { resolveStoragePath, safeUnlink, cleanupOrphanTempFiles } = require('../services/storage.service');

let isRunning = false;

async function runExpirationCleanup(sessionStore = null) {
  if (isRunning) {
    return { skipped: true, deletedFiles: 0, failedFiles: 0, cleanedTempFiles: 0 };
  }

  isRunning = true;
  let deletedFiles = 0;
  let failedFiles = 0;
  let cleanedTempFiles = 0;

  try {
    const nowIso = new Date().toISOString();

    // Step 1: Mark expired active files as pending_delete
    await db('files')
      .where('status', 'active')
      .whereNotNull('expires_at')
      .andWhere('expires_at', '<=', nowIso)
      .update({
        status: 'pending_delete',
        updated_at: nowIso
      });

    // Fetch all pending_delete files (including retries from previous failures)
    const pendingFiles = await db('files')
      .select('id', 'stored_name')
      .where('status', 'pending_delete');

    for (const file of pendingFiles) {
      try {
        // Step 2: Revoke all shares belonging to this file
        await db('shares')
          .where({ file_id: file.id })
          .update({ is_active: false, updated_at: nowIso });

        // Step 3: Remove physical file from storage
        const targetPath = resolveStoragePath(file.stored_name);
        await safeUnlink(targetPath);

        // Step 4: Remove related DB records inside transaction
        await db.transaction(async (trx) => {
          await trx('shares').where({ file_id: file.id }).del();
          await trx('files').where({ id: file.id }).del();
        });

        deletedFiles += 1;
      } catch (err) {
        // Step 5: Log error without sensitive info and keep pending_delete for retry
        failedFiles += 1;
        if (!config.isTest) {
          console.error(`[CLEANUP] Failed to delete expired file id=${file.id}:`, err.message);
        }
      }
    }

    // Remove expired notes (note_shares cascade automatically via FK)
    let deletedNotes = 0;
    try {
      const hasNotesTable = await db.schema.hasTable('notes');
      if (hasNotesTable) {
        deletedNotes = await db('notes')
          .whereNotNull('expires_at')
          .andWhere('expires_at', '<=', nowIso)
          .del();
      }
    } catch (err) {
      if (!config.isTest) {
        console.error('[CLEANUP] Failed to delete expired notes:', err.message);
      }
    }

    // Clean orphaned temp uploads older than 1 hour
    cleanedTempFiles = await cleanupOrphanTempFiles(60 * 60 * 1000);

    // Prune expired sessions
    if (sessionStore && typeof sessionStore.pruneExpired === 'function') {
      await sessionStore.pruneExpired();
    }

    return { skipped: false, deletedFiles, deletedNotes, failedFiles, cleanedTempFiles };
  } catch (err) {
    if (!config.isTest) {
      console.error('[CLEANUP] Unexpected cleanup job error:', err.message);
    }
    return { skipped: false, deletedFiles, deletedNotes: 0, failedFiles, cleanedTempFiles };
  } finally {
    isRunning = false;
  }
}

function startCleanupScheduler(sessionStore = null) {
  if (!cron.validate(config.cleanupCron)) {
    throw new Error(`Invalid CLEANUP_CRON expression: ${config.cleanupCron}`);
  }

  // Run once immediately on server startup
  runExpirationCleanup(sessionStore).catch((err) => {
    console.error('[CLEANUP] Initial startup cleanup failed:', err.message);
  });

  const task = cron.schedule(config.cleanupCron, () => {
    runExpirationCleanup(sessionStore).catch((err) => {
      console.error('[CLEANUP] Scheduled cleanup failed:', err.message);
    });
  });

  return task;
}

module.exports = {
  runExpirationCleanup,
  startCleanupScheduler
};
