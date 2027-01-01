'use strict';

const db = require('../config/database');
const config = require('../config/env');
const { AppError, sendSuccess } = require('../utils/response');
const {
  sanitizeName,
  parsePositiveId,
  parseOptionalExpiresAt,
  isExpired,
  escapeLike,
  parsePagination
} = require('../utils/validation');
const { generateShareToken, hashSharePassword } = require('../services/share.service');

const MAX_NOTE_BYTES = 1024 * 1024; // 1 MB UTF-8 max per note

function deriveTitleFromContent(content) {
  const firstLine = String(content || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return 'ข้อความไม่มีชื่อ';
  const cleaned = firstLine.replace(/[\x00-\x1f\x7f]/g, '').trim();
  if (!cleaned) return 'ข้อความไม่มีชื่อ';
  return cleaned.length > 80 ? `${cleaned.slice(0, 80)}…` : cleaned;
}

function countLines(content) {
  if (!content) return 0;
  return String(content).split(/\r?\n/).length;
}

function formatNoteShare(row) {
  const expired = isExpired(row.expires_at);
  let status = 'active';
  if (!row.is_active) status = 'disabled';
  else if (expired) status = 'expired';

  return {
    id: row.id,
    noteId: row.note_id,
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

function formatNoteRow(row, activeShareMap) {
  const shareInfo = activeShareMap ? activeShareMap.get(row.id) || null : null;
  const content = String(row.content || '');
  return {
    id: row.id,
    title: row.title,
    content,
    size: Number(row.size || 0),
    charCount: content.length,
    lineCount: countLines(content),
    isPinned: Boolean(row.is_pinned),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isShared: Boolean(shareInfo),
    activeShare: shareInfo
  };
}

async function getActiveNoteShareMap(noteIds) {
  const map = new Map();
  if (!noteIds || noteIds.length === 0) return map;
  const nowIso = new Date().toISOString();

  const shares = await db('note_shares')
    .select('id', 'note_id', 'token', 'password_hash', 'expires_at', 'is_active', 'created_at')
    .whereIn('note_id', noteIds)
    .andWhere('is_active', true)
    .andWhere((qb) => {
      qb.whereNull('expires_at').orWhere('expires_at', '>', nowIso);
    })
    .orderBy('created_at', 'desc');

  for (const s of shares) {
    if (!map.has(s.note_id)) {
      map.set(s.note_id, {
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

async function getActiveNoteOrThrow(noteId) {
  const note = await db('notes').where({ id: noteId }).first();
  if (!note || isExpired(note.expires_at)) {
    throw new AppError(404, 'NOTE_NOT_FOUND', 'ไม่พบข้อความหรือข้อความหมดอายุแล้ว');
  }
  return note;
}

function validateNoteContent(rawContent) {
  if (typeof rawContent !== 'string' || rawContent.trim().length === 0) {
    throw new AppError(400, 'EMPTY_CONTENT', 'กรุณากรอกหรือวางข้อความก่อนบันทึก');
  }
  const byteSize = Buffer.byteLength(rawContent, 'utf8');
  if (byteSize > MAX_NOTE_BYTES) {
    throw new AppError(413, 'NOTE_TOO_LARGE', 'ข้อความมีขนาดเกิน 1 MB ต่อรายการ');
  }
  return { content: rawContent, size: byteSize };
}

async function listNotes(req, res, next) {
  try {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const { page, limit, offset } = parsePagination(req.query, 50, 200);
    const nowIso = new Date().toISOString();

    const baseQuery = db('notes').where((qb) => {
      qb.whereNull('expires_at').orWhere('expires_at', '>', nowIso);
    });

    if (rawQuery) {
      const pattern = `%${escapeLike(rawQuery)}%`;
      baseQuery.andWhere((qb) => {
        qb.whereRaw("title LIKE ? ESCAPE '\\'", [pattern]).orWhereRaw(
          "content LIKE ? ESCAPE '\\'",
          [pattern]
        );
      });
    }

    const [{ total }] = await baseQuery.clone().count({ total: 'id' });
    const rows = await baseQuery
      .clone()
      .orderBy('is_pinned', 'desc')
      .orderBy('updated_at', 'desc')
      .orderBy('id', 'desc')
      .limit(limit)
      .offset(offset);

    const shareMap = await getActiveNoteShareMap(rows.map((r) => r.id));
    const notes = rows.map((row) => formatNoteRow(row, shareMap));

    return sendSuccess(
      res,
      { notes, query: rawQuery },
      'ดึงรายการข้อความสำเร็จ',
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

async function createNote(req, res, next) {
  try {
    const { content, size } = validateNoteContent(req.body.content);
    const rawTitle = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const title = rawTitle ? sanitizeName(rawTitle, 'ชื่อข้อความ', 200) : deriveTitleFromContent(content);
    const isPinned = Boolean(req.body.isPinned);
    const expiresAt = parseOptionalExpiresAt(req.body.expiresAt);
    const now = new Date().toISOString();

    const [insertedId] = await db('notes').insert({
      title,
      content,
      size,
      is_pinned: isPinned,
      expires_at: expiresAt,
      created_at: now,
      updated_at: now
    });

    const created = await db('notes').where({ id: insertedId }).first();
    return sendSuccess(res, { note: formatNoteRow(created, null) }, 'บันทึกข้อความสำเร็จ', 201);
  } catch (err) {
    return next(err);
  }
}

async function getNote(req, res, next) {
  try {
    const noteId = parsePositiveId(req.params.id, 'รหัสข้อความ');
    const note = await getActiveNoteOrThrow(noteId);
    const shareMap = await getActiveNoteShareMap([note.id]);
    return sendSuccess(res, { note: formatNoteRow(note, shareMap) }, 'ดึงข้อมูลข้อความสำเร็จ');
  } catch (err) {
    return next(err);
  }
}

async function updateNote(req, res, next) {
  try {
    const noteId = parsePositiveId(req.params.id, 'รหัสข้อความ');
    const existing = await getActiveNoteOrThrow(noteId);
    const updates = {};

    if (req.body.content !== undefined) {
      const { content, size } = validateNoteContent(req.body.content);
      updates.content = content;
      updates.size = size;
    }

    if (req.body.title !== undefined) {
      const rawTitle = typeof req.body.title === 'string' ? req.body.title.trim() : '';
      updates.title = rawTitle
        ? sanitizeName(rawTitle, 'ชื่อข้อความ', 200)
        : deriveTitleFromContent(updates.content !== undefined ? updates.content : existing.content);
    }

    if (req.body.isPinned !== undefined) {
      updates.is_pinned = Boolean(req.body.isPinned);
    }

    if (req.body.expiresAt !== undefined) {
      updates.expires_at = parseOptionalExpiresAt(req.body.expiresAt);
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError(400, 'NO_CHANGES', 'ไม่มีข้อมูลที่ต้องการแก้ไข');
    }

    updates.updated_at = new Date().toISOString();
    await db('notes').where({ id: existing.id }).update(updates);

    const updated = await db('notes').where({ id: existing.id }).first();
    const shareMap = await getActiveNoteShareMap([updated.id]);
    return sendSuccess(res, { note: formatNoteRow(updated, shareMap) }, 'อัปเดตข้อความสำเร็จ');
  } catch (err) {
    return next(err);
  }
}

async function deleteNote(req, res, next) {
  try {
    const noteId = parsePositiveId(req.params.id, 'รหัสข้อความ');
    const deleted = await db('notes').where({ id: noteId }).del();
    if (!deleted) {
      throw new AppError(404, 'NOTE_NOT_FOUND', 'ไม่พบข้อความที่ต้องการ');
    }
    return sendSuccess(res, { deletedNoteId: noteId }, 'ลบข้อความเรียบร้อยแล้ว');
  } catch (err) {
    return next(err);
  }
}

async function listNoteShares(req, res, next) {
  try {
    const noteId = parsePositiveId(req.params.id, 'รหัสข้อความ');
    await getActiveNoteOrThrow(noteId);

    const rows = await db('note_shares')
      .where({ note_id: noteId })
      .orderBy('created_at', 'desc');

    return sendSuccess(res, { shares: rows.map(formatNoteShare) }, 'ดึงรายการลิงก์แชร์ข้อความสำเร็จ');
  } catch (err) {
    return next(err);
  }
}

async function createNoteShare(req, res, next) {
  try {
    const noteId = parsePositiveId(req.params.id, 'รหัสข้อความ');
    await getActiveNoteOrThrow(noteId);

    const passwordHash = await hashSharePassword(req.body.password);
    const expiresAt = parseOptionalExpiresAt(req.body.expiresAt);
    const token = generateShareToken();
    const now = new Date().toISOString();

    const [insertedId] = await db('note_shares').insert({
      note_id: noteId,
      token,
      password_hash: passwordHash,
      expires_at: expiresAt,
      is_active: true,
      created_at: now,
      updated_at: now
    });

    const created = await db('note_shares').where({ id: insertedId }).first();
    return sendSuccess(res, { share: formatNoteShare(created) }, 'สร้างลิงก์แชร์ข้อความสำเร็จ', 201);
  } catch (err) {
    return next(err);
  }
}

async function updateNoteShare(req, res, next) {
  try {
    const shareId = parsePositiveId(req.params.shareId, 'รหัสลิงก์แชร์');
    const existing = await db('note_shares').where({ id: shareId }).first();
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
    await db('note_shares').where({ id: shareId }).update(updates);

    const updated = await db('note_shares').where({ id: shareId }).first();
    return sendSuccess(res, { share: formatNoteShare(updated) }, 'อัปเดตลิงก์แชร์ข้อความสำเร็จ');
  } catch (err) {
    return next(err);
  }
}

async function deleteNoteShare(req, res, next) {
  try {
    const shareId = parsePositiveId(req.params.shareId, 'รหัสลิงก์แชร์');
    const deleted = await db('note_shares').where({ id: shareId }).del();
    if (!deleted) {
      throw new AppError(404, 'SHARE_NOT_FOUND', 'ไม่พบลิงก์แชร์ที่ต้องการ');
    }
    return sendSuccess(res, { deletedShareId: shareId }, 'ยกเลิกลิงก์แชร์ข้อความเรียบร้อยแล้ว');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  MAX_NOTE_BYTES,
  listNotes,
  createNote,
  getNote,
  updateNote,
  deleteNote,
  listNoteShares,
  createNoteShare,
  updateNoteShare,
  deleteNoteShare
};
