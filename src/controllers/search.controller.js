'use strict';

const db = require('../config/database');
const { sendSuccess } = require('../utils/response');
const { escapeLike, parsePagination } = require('../utils/validation');
const { formatFileRow, getActiveShareMap } = require('./file.controller');

async function search(req, res, next) {
  try {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const { page, limit, offset } = parsePagination(req.query, 50, 200);

    if (!rawQuery) {
      return sendSuccess(
        res,
        { query: '', folders: [], files: [] },
        'กรุณาระบุคำค้นหา',
        200,
        { page, limit, total: 0, totalPages: 1 }
      );
    }

    const escaped = escapeLike(rawQuery);
    const pattern = `%${escaped}%`;
    const normalizedExt = rawQuery.replace(/^\./, '').toLowerCase();
    const nowIso = new Date().toISOString();

    const folders =
      page === 1
        ? await db('folders')
            .select('id', 'parent_id', 'name', 'created_at', 'updated_at')
            .whereRaw("name LIKE ? ESCAPE '\\'", [pattern])
            .orderBy('name', 'asc')
            .limit(50)
        : [];

    const fileQuery = db('files')
      .leftJoin('folders', 'files.folder_id', 'folders.id')
      .where('files.status', 'active')
      .andWhere((qb) => {
        qb.whereNull('files.expires_at').orWhere('files.expires_at', '>', nowIso);
      })
      .andWhere((qb) => {
        qb.whereRaw("files.display_name LIKE ? ESCAPE '\\'", [pattern]);
        if (normalizedExt && /^[a-z0-9]+$/i.test(normalizedExt)) {
          qb.orWhere('files.extension', normalizedExt);
        }
      });

    const [{ total }] = await fileQuery.clone().count({ total: 'files.id' });

    const rows = await fileQuery
      .clone()
      .select('files.*', 'folders.name as folder_name')
      .orderBy('files.created_at', 'desc')
      .limit(limit)
      .offset(offset);

    const shareMap = await getActiveShareMap(rows.map((r) => r.id));
    const files = rows.map((row) => formatFileRow(row, shareMap));

    return sendSuccess(
      res,
      {
        query: rawQuery,
        folders,
        files
      },
      'ค้นหาข้อมูลสำเร็จ',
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

module.exports = {
  search
};
