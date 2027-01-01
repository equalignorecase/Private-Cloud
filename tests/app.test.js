'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const http = require('http');

// Isolated temporary workspace for test suite
const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'private-cloud-test-'));
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters-123456';
process.env.DATABASE_PATH = path.join(testRoot, 'test.sqlite');
process.env.STORAGE_PATH = path.join(testRoot, 'storage');
process.env.TEMP_PATH = path.join(testRoot, 'temp');
process.env.MAX_FILE_SIZE = String(2 * 1024 * 1024); // 2 MB limit in tests to verify rejection cleanly
process.env.SHARE_VERIFY_RATE_LIMIT_MAX = '100';
process.env.API_RATE_LIMIT_MAX = '1000';

const db = require('../src/config/database');
const { createApp } = require('../src/app');
const { resolveStoragePath } = require('../src/services/storage.service');
const { runExpirationCleanup } = require('../src/jobs/cleanup.job');

class TestClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
    this.csrfToken = null;
  }

  getCookieHeader() {
    const pairs = [];
    for (const [k, v] of this.cookies.entries()) {
      pairs.push(`${k}=${v}`);
    }
    return pairs.join('; ');
  }

  captureCookies(res) {
    const setCookies = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [];
    for (const header of setCookies) {
      const [pair] = header.split(';');
      const eq = pair.indexOf('=');
      if (eq > 0) {
        const name = pair.slice(0, eq).trim();
        const val = pair.slice(eq + 1).trim();
        if (val === '') {
          this.cookies.delete(name);
        } else {
          this.cookies.set(name, val);
        }
      }
    }
  }

  async request(urlPath, options = {}) {
    const headers = { ...(options.headers || {}) };
    const cookieHeader = this.getCookieHeader();
    if (cookieHeader) headers.Cookie = cookieHeader;

    const method = (options.method || 'GET').toUpperCase();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && this.csrfToken && !options.skipCsrf) {
      headers['X-CSRF-Token'] = this.csrfToken;
    }

    let body = options.body;
    if (body && typeof body === 'object' && !(body instanceof FormData) && !Buffer.isBuffer(body)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    const res = await fetch(`${this.baseUrl}${urlPath}`, {
      method,
      headers,
      body,
      redirect: options.redirect || 'manual'
    });

    this.captureCookies(res);
    const contentType = res.headers.get('content-type') || '';
    let data = null;
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else if (options.rawBuffer) {
      data = Buffer.from(await res.arrayBuffer());
    } else {
      data = await res.text();
    }

    return { status: res.status, headers: res.headers, data };
  }

  async initCsrf() {
    const res = await this.request('/api/system/csrf');
    assert.equal(res.status, 200);
    this.csrfToken = res.data.data.csrfToken;
    return this.csrfToken;
  }
}

let server;
let sessionStore;
let baseUrl;

// Minimal valid 1x1 PNG binary
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489' +
    '0000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

test.before(async () => {
  await db.migrate.latest();

  const built = createApp();
  sessionStore = built.sessionStore;
  server = http.createServer(built.app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await db.destroy();
  await fsp.rm(testRoot, { recursive: true, force: true });
});

test('Direct Dashboard access without login, system config, CSRF protection, and storage dir isolation', async () => {
  const client = new TestClient(baseUrl);

  const dashRes = await client.request('/');
  assert.equal(dashRes.status, 200);
  assert.ok(dashRes.data.includes('Private Cloud'));

  // SPA page routes all serve Dashboard HTML directly (for refresh & direct navigation)
  for (const route of ['/notes', '/recent', '/shared', '/storage', '/search?q=pdf', '/folder/test', '/folder/a/b']) {
    const r = await client.request(route);
    assert.equal(r.status, 200, `Expected 200 for ${route}`);
    assert.ok(r.data.includes('Private Cloud'));
  }

  const loginPageRes = await client.request('/login');
  assert.equal(loginPageRes.status, 404);

  const cfgRes = await client.request('/api/system/config');
  assert.equal(cfgRes.status, 200);
  assert.ok(cfgRes.data.data.limits.maxFileSize > 0);

  // State-changing request without CSRF token must fail with 403
  const noCsrfRes = await client.request('/api/folders', {
    method: 'POST',
    body: { name: 'should-fail' },
    skipCsrf: true
  });
  assert.equal(noCsrfRes.status, 403);
  assert.equal(noCsrfRes.data.error.code, 'CSRF_INVALID');

  // Storage directory is never exposed statically
  const staticProbe = await client.request('/data/storage/');
  assert.equal(staticProbe.status, 404);
});

test('Upload single/multi files, reject oversized file, aborted upload cleanup', async () => {
  const client = new TestClient(baseUrl);
  await client.initCsrf();

  // Single upload with Thai filename
  const form1 = new FormData();
  form1.append('file', new Blob(['สวัสดี Private Cloud 123'], { type: 'text/plain' }), 'รายงานประจำปี.txt');
  const up1 = await client.request('/api/files/upload', { method: 'POST', body: form1 });
  assert.equal(up1.status, 201);
  assert.equal(up1.data.data.file.displayName, 'รายงานประจำปี.txt');
  assert.equal(up1.data.data.file.previewKind, 'text');

  // Multi-file upload (PNG + dangerous HTML spoofed as image/png)
  const form2 = new FormData();
  form2.append('files', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'photo.png');
  form2.append(
    'files',
    new Blob(['<!doctype html><script>alert(1)</script>'], { type: 'image/png' }),
    'malicious.html'
  );
  const up2 = await client.request('/api/files/upload', { method: 'POST', body: form2 });
  assert.equal(up2.status, 201);
  assert.equal(up2.data.data.files.length, 2);

  const pngFile = up2.data.data.files.find((f) => f.displayName === 'photo.png');
  const htmlFile = up2.data.data.files.find((f) => f.displayName === 'malicious.html');
  assert.equal(pngFile.previewKind, 'image');
  assert.equal(htmlFile.previewKind, 'none');
  assert.equal(htmlFile.mimeType, 'application/octet-stream');

  // Preview checks: PNG inline, HTML forced attachment (XSS defense)
  const pngPrev = await client.request(`/api/files/${pngFile.id}/preview`, { rawBuffer: true });
  assert.equal(pngPrev.status, 200);
  assert.equal(pngPrev.headers.get('content-type'), 'image/png');
  assert.ok(pngPrev.headers.get('content-disposition').startsWith('inline;'));
  assert.deepEqual(pngPrev.data, VALID_PNG_BUFFER);

  const htmlPrev = await client.request(`/api/files/${htmlFile.id}/preview`);
  assert.equal(htmlPrev.status, 200);
  assert.equal(htmlPrev.headers.get('content-type'), 'application/octet-stream');
  assert.ok(htmlPrev.headers.get('content-disposition').startsWith('attachment;'));

  // HTTP Range request support on download
  const rangeRes = await client.request(`/api/files/${pngFile.id}/download`, {
    headers: { Range: 'bytes=0-7' },
    rawBuffer: true
  });
  assert.equal(rangeRes.status, 206);
  assert.equal(rangeRes.headers.get('content-range'), `bytes 0-7/${VALID_PNG_BUFFER.length}`);
  assert.deepEqual(rangeRes.data, VALID_PNG_BUFFER.subarray(0, 8));

  // Oversized file (> 2 MB test limit) rejected with 413 and zero temp residue
  const bigBuf = Buffer.alloc(2 * 1024 * 1024 + 1024, 65);
  const bigForm = new FormData();
  bigForm.append('file', new Blob([bigBuf], { type: 'application/octet-stream' }), 'too-big.bin');
  const bigRes = await client.request('/api/files/upload', { method: 'POST', body: bigForm });
  assert.equal(bigRes.status, 413);
  assert.equal(bigRes.data.error.code, 'FILE_TOO_LARGE');

  const tempFiles = (await fsp.readdir(process.env.TEMP_PATH)).filter((f) => f !== '.gitkeep');
  assert.equal(tempFiles.length, 0);

  // Aborted upload mid-stream leaves no orphan temp files
  await new Promise((resolve) => {
    const req = http.request(
      `${baseUrl}/api/files/upload`,
      {
        method: 'POST',
        headers: {
          Cookie: client.getCookieHeader(),
          'X-CSRF-Token': client.csrfToken,
          'Content-Type': 'multipart/form-data; boundary=----AbortTestBoundary',
          'Content-Length': String(1024 * 500)
        }
      }
    );
    req.on('error', () => resolve());
    req.write('------AbortTestBoundary\r\nContent-Disposition: form-data; name="file"; filename="partial.bin"\r\nContent-Type: application/octet-stream\r\n\r\n');
    req.write(Buffer.alloc(32 * 1024, 90));
    setTimeout(() => {
      req.destroy();
      setTimeout(resolve, 150);
    }, 50);
  });

  const tempAfterAbort = (await fsp.readdir(process.env.TEMP_PATH)).filter((f) => f !== '.gitkeep');
  assert.equal(tempAfterAbort.length, 0);
});

test('Folders, file rename (disk name unchanged), move, Thai search, and folder recursive delete', async () => {
  const client = new TestClient(baseUrl);
  await client.initCsrf();

  // Create parent & child folder
  const f1 = await client.request('/api/folders', { method: 'POST', body: { name: 'เอกสารสำคัญ' } });
  assert.equal(f1.status, 201);
  const parentId = f1.data.data.folder.id;

  const f2 = await client.request('/api/folders', {
    method: 'POST',
    body: { name: 'ปี 2570', parentId }
  });
  assert.equal(f2.status, 201);
  const childId = f2.data.data.folder.id;

  // Resolve folder path by nested Thai names (for /folder/เอกสารสำคัญ/ปี 2570)
  const resolved = await client.request(
    `/api/folders/resolve?path=${encodeURIComponent('เอกสารสำคัญ/ปี 2570')}`
  );
  assert.equal(resolved.status, 200);
  assert.equal(resolved.data.data.folder.id, childId);
  assert.equal(resolved.data.data.breadcrumb.length, 2);
  assert.equal(resolved.data.data.breadcrumb[0].name, 'เอกสารสำคัญ');
  assert.equal(resolved.data.data.breadcrumb[1].name, 'ปี 2570');

  const missingResolve = await client.request(
    `/api/folders/resolve?path=${encodeURIComponent('เอกสารสำคัญ/ไม่มีอยู่จริง')}`
  );
  assert.equal(missingResolve.status, 404);
  assert.equal(missingResolve.data.error.code, 'FOLDER_NOT_FOUND');

  // Cannot move parent into its own child
  const badMove = await client.request(`/api/folders/${parentId}`, {
    method: 'PATCH',
    body: { parentId: childId }
  });
  assert.equal(badMove.status, 400);

  // Upload file into child folder
  const form = new FormData();
  form.append('folderId', String(childId));
  form.append('file', new Blob(['ข้อมูลลับ'], { type: 'text/plain' }), 'บันทึกการประชุม.txt');
  const up = await client.request('/api/files/upload', { method: 'POST', body: form });
  assert.equal(up.status, 201);
  const fileId = up.data.data.file.id;

  const dbBefore = await db('files').where({ id: fileId }).first();
  const storedNameBefore = dbBefore.stored_name;

  // Rename file: display_name changes, physical stored_name stays identical
  const renameRes = await client.request(`/api/files/${fileId}`, {
    method: 'PATCH',
    body: { displayName: 'สรุปการประชุมใหม่.txt' }
  });
  assert.equal(renameRes.status, 200);
  assert.equal(renameRes.data.data.file.displayName, 'สรุปการประชุมใหม่.txt');

  const dbAfter = await db('files').where({ id: fileId }).first();
  assert.equal(dbAfter.stored_name, storedNameBefore);

  // Thai search finds renamed file
  const searchRes = await client.request(`/api/search?q=${encodeURIComponent('สรุปการประชุม')}`);
  assert.equal(searchRes.status, 200);
  assert.equal(searchRes.data.data.files.length, 1);
  assert.equal(searchRes.data.data.files[0].id, fileId);

  // Folder detail shows recursive file count
  const folderInfo = await client.request(`/api/folders/${parentId}`);
  assert.equal(folderInfo.status, 200);
  assert.equal(folderInfo.data.data.stats.subfolderCount, 1);
  assert.equal(folderInfo.data.data.stats.fileCount, 1);

  // Deleting parent removes child folder, DB file row, and physical file
  const diskPath = resolveStoragePath(storedNameBefore);
  assert.equal(fs.existsSync(diskPath), true);

  const delFolder = await client.request(`/api/folders/${parentId}`, { method: 'DELETE' });
  assert.equal(delFolder.status, 200);
  assert.equal(fs.existsSync(diskPath), false);
});

test('File sharing: password protection, expiry separation, revocation, and file expiration cleanup', async () => {
  const client = new TestClient(baseUrl);
  await client.initCsrf();

  // Upload test file
  const form = new FormData();
  form.append('file', new Blob(['share-payload-content'], { type: 'text/plain' }), 'shared-doc.txt');
  const up = await client.request('/api/files/upload', { method: 'POST', body: form });
  assert.equal(up.status, 201);
  const fileId = up.data.data.file.id;

  // Create password-protected share
  const shareRes = await client.request('/api/shares', {
    method: 'POST',
    body: { fileId, password: 'LinkPassword99' }
  });
  assert.equal(shareRes.status, 201);
  const share = shareRes.data.data.share;
  assert.ok(share.token.length >= 24);
  assert.notEqual(share.token, String(fileId));
  assert.equal(share.hasPassword, true);
  assert.equal('password_hash' in share, false);

  // Guest checks share info & cannot download before verifying password
  const guest = new TestClient(baseUrl);
  const pubInfo = await guest.request(`/api/public/shares/${share.token}`);
  assert.equal(pubInfo.status, 200);
  assert.equal(pubInfo.data.data.requiresPassword, true);
  assert.equal(pubInfo.data.data.isVerified, false);

  const blockedDl = await guest.request(`/api/public/shares/${share.token}/download`);
  assert.equal(blockedDl.status, 403);

  // Wrong password rejected
  await guest.initCsrf();
  const badPw = await guest.request(`/api/public/shares/${share.token}/verify`, {
    method: 'POST',
    body: { password: 'WrongLinkPassword' }
  });
  assert.equal(badPw.status, 401);

  // Correct password unlocks download for this session
  const goodPw = await guest.request(`/api/public/shares/${share.token}/verify`, {
    method: 'POST',
    body: { password: 'LinkPassword99' }
  });
  assert.equal(goodPw.status, 200);

  const okDl = await guest.request(`/api/public/shares/${share.token}/download`);
  assert.equal(okDl.status, 200);
  assert.equal(okDl.data, 'share-payload-content');

  // Expired share link cannot be downloaded, AND original file remains intact
  const pastIso = new Date(Date.now() - 60_000).toISOString();
  await db('shares').where({ id: share.id }).update({ expires_at: pastIso });

  const expiredLinkRes = await guest.request(`/api/public/shares/${share.token}/download`);
  assert.equal(expiredLinkRes.status, 410);
  assert.equal(expiredLinkRes.data.error.code, 'SHARE_EXPIRED');

  // Run cleanup job: expired share must NOT delete the original file
  await runExpirationCleanup(sessionStore);
  const ownerFileCheck = await client.request(`/api/files/${fileId}`);
  assert.equal(ownerFileCheck.status, 200);

  // Revoked share link cannot be accessed
  await db('shares').where({ id: share.id }).update({ expires_at: null, is_active: false });
  const revokedRes = await guest.request(`/api/public/shares/${share.token}`);
  assert.equal(revokedRes.status, 410);
  assert.equal(revokedRes.data.error.code, 'SHARE_REVOKED');

  // File expiration: immediately denied before cleanup, then physically removed by cleanup
  const fileRow = await db('files').where({ id: fileId }).first();
  const physicalPath = resolveStoragePath(fileRow.stored_name);
  assert.equal(fs.existsSync(physicalPath), true);

  await db('files').where({ id: fileId }).update({ expires_at: pastIso });

  const immediateDeny = await client.request(`/api/files/${fileId}/download`);
  assert.equal(immediateDeny.status, 404);

  const cleanupResult = await runExpirationCleanup(sessionStore);
  assert.equal(cleanupResult.deletedFiles, 1);
  assert.equal(fs.existsSync(physicalPath), false);
  const rowAfterCleanup = await db('files').where({ id: fileId }).first();
  assert.equal(rowAfterCleanup, undefined);
});

test('Security & persistence: path traversal blocked, storage info works, data survives server restart', async () => {
  // Path traversal defense
  assert.throws(() => resolveStoragePath('../test.sqlite'), /เส้นทางไฟล์ไม่ถูกต้อง/);
  assert.throws(() => resolveStoragePath('..\\test.sqlite'), /เส้นทางไฟล์ไม่ถูกต้อง/);
  assert.throws(() => resolveStoragePath('/etc/passwd'), /เส้นทางไฟล์ไม่ถูกต้อง/);

  const client = new TestClient(baseUrl);
  await client.initCsrf();

  // Storage info returns real stats
  const infoRes = await client.request('/api/storage/info');
  assert.equal(infoRes.status, 200);
  assert.equal(typeof infoRes.data.data.totalFiles, 'number');
  assert.ok(infoRes.data.data.diskTotalBytes > 0);
  assert.ok(infoRes.data.data.diskFreeBytes > 0);

  // Simulate server restart: stop server #1 and start fresh Express app #2 using same SQLite DB
  await new Promise((resolve) => server.close(resolve));
  const restarted = createApp();
  sessionStore = restarted.sessionStore;
  server = http.createServer(restarted.app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
  client.baseUrl = baseUrl;

  // Previously uploaded files and session CSRF token remain valid after restart
  const filesAfterRestart = await client.request('/api/files');
  assert.equal(filesAfterRestart.status, 200);
  assert.ok(filesAfterRestart.data.data.files.length >= 1);

  const folderAfterRestart = await client.request('/api/folders', {
    method: 'POST',
    body: { name: 'หลังรีสตาร์ต' }
  });
  assert.equal(folderAfterRestart.status, 201);
});

test('Notes: CRUD, auto-title, pin sorting, Thai content search, password-protected /s/:token share, and expiry cleanup', async () => {
  const client = new TestClient(baseUrl);
  await client.initCsrf();

  // Create note without title -> auto-derived from first non-empty line
  const c1 = await client.request('/api/notes', {
    method: 'POST',
    body: { content: '\n  รหัส Wi-Fi บ้าน\nPass: 12345678\nLine 3' }
  });
  assert.equal(c1.status, 201);
  const note1 = c1.data.data.note;
  assert.equal(note1.title, 'รหัส Wi-Fi บ้าน');
  assert.equal(note1.lineCount, 4);

  // Reject note > 1 MB
  const tooBig = await client.request('/api/notes', {
    method: 'POST',
    body: { content: 'A'.repeat(1024 * 1024 + 10) }
  });
  assert.equal(tooBig.status, 413);

  // Create second pinned note & verify pinned appears first
  const c2 = await client.request('/api/notes', {
    method: 'POST',
    body: { title: 'บันทึกสำคัญ', content: 'ข้อความสำหรับทดสอบค้นหาภาษาไทย', isPinned: true }
  });
  assert.equal(c2.status, 201);
  const note2 = c2.data.data.note;

  const listRes = await client.request('/api/notes');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.data.notes[0].id, note2.id);

  // Search matches note body in Thai
  const searchRes = await client.request(`/api/notes?q=${encodeURIComponent('ค้นหาภาษาไทย')}`);
  assert.equal(searchRes.status, 200);
  assert.equal(searchRes.data.data.notes.length, 1);
  assert.equal(searchRes.data.data.notes[0].id, note2.id);

  // Create password-protected public share for note via unified /s/:token
  const shareRes = await client.request(`/api/notes/${note1.id}/shares`, {
    method: 'POST',
    body: { password: 'NoteSecret99' }
  });
  assert.equal(shareRes.status, 201);
  const share = shareRes.data.data.share;
  assert.ok(share.token.length >= 24);
  assert.equal(share.hasPassword, true);

  // Guest cannot see content or download before verifying password
  const guest = new TestClient(baseUrl);
  const pubBefore = await guest.request(`/api/public/shares/${share.token}`);
  assert.equal(pubBefore.status, 200);
  assert.equal(pubBefore.data.data.kind, 'note');
  assert.equal(pubBefore.data.data.requiresPassword, true);
  assert.equal(pubBefore.data.data.isVerified, false);
  assert.equal(pubBefore.data.data.content, null);

  const dlBlocked = await guest.request(`/api/public/shares/${share.token}/download`);
  assert.equal(dlBlocked.status, 403);

  // Verify password unlocks content and .txt download
  await guest.initCsrf();
  const verifyOk = await guest.request(`/api/public/shares/${share.token}/verify`, {
    method: 'POST',
    body: { password: 'NoteSecret99' }
  });
  assert.equal(verifyOk.status, 200);
  assert.ok(verifyOk.data.data.content.includes('Pass: 12345678'));

  const dlOk = await guest.request(`/api/public/shares/${share.token}/download`);
  assert.equal(dlOk.status, 200);
  assert.ok(dlOk.headers.get('content-type').includes('text/plain'));
  assert.ok(dlOk.data.includes('Pass: 12345678'));

  // Expired note is denied immediately and purged by cleanup job
  const pastIso = new Date(Date.now() - 60_000).toISOString();
  await db('notes').where({ id: note1.id }).update({ expires_at: pastIso });

  const deniedOwner = await client.request(`/api/notes/${note1.id}`);
  assert.equal(deniedOwner.status, 404);
  const deniedGuest = await guest.request(`/api/public/shares/${share.token}`);
  assert.equal(deniedGuest.status, 404);

  const cleanup = await runExpirationCleanup(sessionStore);
  assert.equal(cleanup.deletedNotes, 1);
  const rowAfter = await db('notes').where({ id: note1.id }).first();
  assert.equal(rowAfter, undefined);
});
