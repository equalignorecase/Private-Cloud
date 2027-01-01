'use strict';

const db = require('../config/database');
const { AppError, sendSuccess } = require('../utils/response');
const { sanitizeName, parsePositiveId, parseOptionalFolderId } = require('../utils/validation');
const { resolveStoragePath, safeUnlink } = require('../services/storage.service');

async function getBreadcrumb(folderId) {
  const trail = [];
  let currentId = folderId;
  const visited = new Set();

  while (currentId !== null && currentId !== undefined) {
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const folder = await db('folders').select('id', 'parent_id', 'name').where({ id: currentId }).first();
    if (!folder) break;
    trail.unshift({ id: folder.id, name: folder.name, parentId: folder.parent_id });
    currentId = folder.parent_id;
  }

  return trail;
}

async function getDescendantFolderIds(rootFolderId) {
  const allFolders = await db('folders').select('id', 'parent_id');
  const childrenMap = new Map();
  for (const f of allFolders) {
    const key = f.parent_id === null ? 'root' : f.parent_id;
    if (!childrenMap.has(key)) childrenMap.set(key, []);
    childrenMap.get(key).push(f.id);
  }

  const result = [];
  const stack = [rootFolderId];
  const visited = new Set();

  while (stack.length > 0) {
    const current = stack.pop();
    if (visited.has(current)) continue;
    visited.add(current);
    result.push(current);
    const children = childrenMap.get(current) || [];
    for (const childId of children) {
      stack.push(childId);
    }
  }

  return result;
}

async function listFolders(req, res, next) {
  try {
    const fetchAll = req.query.all === 'true';

    if (fetchAll) {
      const folders = await db('folders')
        .select('id', 'parent_id', 'name', 'created_at', 'updated_at')
        .orderBy('name', 'asc');
      return sendSuccess(res, { folders }, 'ดึงรายการโฟลเดอร์ทั้งหมดสำเร็จ');
    }

    const parentId = parseOptionalFolderId(req.query.parentId);
    if (parentId !== null) {
      const parentExists = await db('folders').where({ id: parentId }).first();
      if (!parentExists) {
        throw new AppError(404, 'FOLDER_NOT_FOUND', 'ไม่พบโฟลเดอร์ที่ต้องการ');
      }
    }

    const sortBy = req.query.sortBy === 'created_at' ? 'created_at' : 'name';
    const sortOrder = req.query.sortOrder === 'desc' ? 'desc' : 'asc';

    const query = db('folders').select('id', 'parent_id', 'name', 'created_at', 'updated_at');
    if (parentId === null) {
      query.whereNull('parent_id');
    } else {
      query.where({ parent_id: parentId });
    }
    const folders = await query.orderBy(sortBy, sortOrder);

    const breadcrumb = parentId !== null ? await getBreadcrumb(parentId) : [];

    return sendSuccess(res, { folders, breadcrumb, currentFolderId: parentId }, 'ดึงรายการโฟลเดอร์สำเร็จ');
  } catch (err) {
    return next(err);
  }
}

async function createFolder(req, res, next) {
  try {
    const name = sanitizeName(req.body.name, 'ชื่อโฟลเดอร์', 120);
    const parentId = parseOptionalFolderId(req.body.parentId);

    if (parentId !== null) {
      const parentFolder = await db('folders').where({ id: parentId }).first();
      if (!parentFolder) {
        throw new AppError(404, 'PARENT_NOT_FOUND', 'ไม่พบโฟลเดอร์ปลายทาง');
      }
    }

    const duplicateQuery = db('folders').whereRaw('LOWER(name) = LOWER(?)', [name]);
    if (parentId === null) {
      duplicateQuery.whereNull('parent_id');
    } else {
      duplicateQuery.where({ parent_id: parentId });
    }
    const duplicate = await duplicateQuery.first();
    if (duplicate) {
      throw new AppError(409, 'FOLDER_EXISTS', 'มีโฟลเดอร์ชื่อนี้อยู่ในตำแหน่งเดียวกันแล้ว');
    }

    const now = new Date().toISOString();
    const [insertedId] = await db('folders').insert({
      parent_id: parentId,
      name,
      created_at: now,
      updated_at: now
    });

    const folder = await db('folders').where({ id: insertedId }).first();
    return sendSuccess(res, { folder }, 'สร้างโฟลเดอร์สำเร็จ', 201);
  } catch (err) {
    return next(err);
  }
}

async function getFolder(req, res, next) {
  try {
    const folderId = parsePositiveId(req.params.id, 'รหัสโฟลเดอร์');
    const folder = await db('folders').where({ id: folderId }).first();
    if (!folder) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'ไม่พบโฟลเดอร์ที่ต้องการ');
    }

    const breadcrumb = await getBreadcrumb(folderId);
    const descendantIds = await getDescendantFolderIds(folderId);
    const nowIso = new Date().toISOString();

    const [fileSummary] = await db('files')
      .whereIn('folder_id', descendantIds)
      .andWhere('status', 'active')
      .andWhere((qb) => {
        qb.whereNull('expires_at').orWhere('expires_at', '>', nowIso);
      })
      .count({ fileCount: 'id' })
      .sum({ totalSize: 'size' });

    return sendSuccess(
      res,
      {
        folder,
        breadcrumb,
        stats: {
          subfolderCount: Math.max(0, descendantIds.length - 1),
          fileCount: Number(fileSummary && fileSummary.fileCount ? fileSummary.fileCount : 0),
          totalSize: Number(fileSummary && fileSummary.totalSize ? fileSummary.totalSize : 0)
        }
      },
      'ดึงข้อมูลโฟลเดอร์สำเร็จ'
    );
  } catch (err) {
    return next(err);
  }
}

async function updateFolder(req, res, next) {
  try {
    const folderId = parsePositiveId(req.params.id, 'รหัสโฟลเดอร์');
    const existing = await db('folders').where({ id: folderId }).first();
    if (!existing) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'ไม่พบโฟลเดอร์ที่ต้องการ');
    }

    const updates = {};

    let targetName = existing.name;
    let targetParentId = existing.parent_id;

    if (req.body.name !== undefined) {
      targetName = sanitizeName(req.body.name, 'ชื่อโฟลเดอร์', 120);
      updates.name = targetName;
    }

    if (req.body.parentId !== undefined) {
      targetParentId = parseOptionalFolderId(req.body.parentId);
      if (targetParentId === folderId) {
        throw new AppError(400, 'INVALID_MOVE', 'ไม่สามารถย้ายโฟลเดอร์เข้าไปในตัวเองได้');
      }
      if (targetParentId !== null) {
        const parentExists = await db('folders').where({ id: targetParentId }).first();
        if (!parentExists) {
          throw new AppError(404, 'PARENT_NOT_FOUND', 'ไม่พบโฟลเดอร์ปลายทาง');
        }
        const descendants = await getDescendantFolderIds(folderId);
        if (descendants.includes(targetParentId)) {
          throw new AppError(400, 'INVALID_MOVE', 'ไม่สามารถย้ายโฟลเดอร์เข้าไปในโฟลเดอร์ย่อยของตัวเองได้');
        }
      }
      updates.parent_id = targetParentId;
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError(400, 'NO_CHANGES', 'ไม่มีข้อมูลที่ต้องการแก้ไข');
    }

    const duplicateQuery = db('folders')
      .whereNot({ id: folderId })
      .whereRaw('LOWER(name) = LOWER(?)', [targetName]);
    if (targetParentId === null) {
      duplicateQuery.whereNull('parent_id');
    } else {
      duplicateQuery.where({ parent_id: targetParentId });
    }
    const duplicate = await duplicateQuery.first();
    if (duplicate) {
      throw new AppError(409, 'FOLDER_EXISTS', 'มีโฟลเดอร์ชื่อนี้อยู่ในตำแหน่งปลายทางแล้ว');
    }

    updates.updated_at = new Date().toISOString();
    await db('folders').where({ id: folderId }).update(updates);

    const updated = await db('folders').where({ id: folderId }).first();
    return sendSuccess(res, { folder: updated }, 'แก้ไขโฟลเดอร์สำเร็จ');
  } catch (err) {
    return next(err);
  }
}

async function deleteFolder(req, res, next) {
  try {
    const folderId = parsePositiveId(req.params.id, 'รหัสโฟลเดอร์');
    const existing = await db('folders').where({ id: folderId }).first();
    if (!existing) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'ไม่พบโฟลเดอร์ที่ต้องการ');
    }

    const descendantIds = await getDescendantFolderIds(folderId);
    let storedNamesToDelete = [];

    await db.transaction(async (trx) => {
      const filesInTree = await trx('files')
        .select('id', 'stored_name')
        .whereIn('folder_id', descendantIds);

      storedNamesToDelete = filesInTree.map((f) => f.stored_name);

      if (filesInTree.length > 0) {
        const fileIds = filesInTree.map((f) => f.id);
        await trx('shares').whereIn('file_id', fileIds).del();
        await trx('files').whereIn('id', fileIds).del();
      }

      await trx('folders').where({ id: folderId }).del();
    });

    for (const storedName of storedNamesToDelete) {
      try {
        const targetPath = resolveStoragePath(storedName);
        await safeUnlink(targetPath);
      } catch (err) {
        console.error('[FOLDER_DELETE] Failed to remove file from disk:', err.message);
      }
    }

    return sendSuccess(
      res,
      {
        deletedFolderId: folderId,
        deletedFoldersCount: descendantIds.length,
        deletedFilesCount: storedNamesToDelete.length
      },
      'ลบโฟลเดอร์เรียบร้อยแล้ว'
    );
  } catch (err) {
    return next(err);
  }
}

async function resolveFolderByPath(req, res, next) {
  try {
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '';
    const segments = rawPath
      .split('/')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);

    if (segments.length === 0) {
      return sendSuccess(
        res,
        { folder: null, breadcrumb: [] },
        'ตำแหน่งโฟลเดอร์หลัก'
      );
    }

    let parentId = null;
    let currentFolder = null;
    const breadcrumb = [];

    for (const seg of segments) {
      if (seg === '.' || seg === '..') {
        throw new AppError(404, 'FOLDER_NOT_FOUND', 'ไม่พบโฟลเดอร์ที่ต้องการ');
      }
      const query = db('folders')
        .select('id', 'parent_id', 'name', 'created_at', 'updated_at')
        .whereRaw('LOWER(name) = LOWER(?)', [seg]);
      if (parentId === null) {
        query.whereNull('parent_id');
      } else {
        query.where({ parent_id: parentId });
      }
      const found = await query.first();
      if (!found) {
        throw new AppError(404, 'FOLDER_NOT_FOUND', 'ไม่พบโฟลเดอร์ที่ต้องการ');
      }
      currentFolder = found;
      parentId = found.id;
      breadcrumb.push({ id: found.id, name: found.name, parentId: found.parent_id });
    }

    return sendSuccess(
      res,
      { folder: currentFolder, breadcrumb },
      'ค้นหาตำแหน่งโฟลเดอร์สำเร็จ'
    );
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getBreadcrumb,
  listFolders,
  createFolder,
  resolveFolderByPath,
  getFolder,
  updateFolder,
  deleteFolder
};
