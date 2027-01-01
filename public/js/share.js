'use strict';

(function initPublicSharePage() {
  const {
    fetchCsrfToken,
    apiRequest,
    formatBytes,
    formatDateTime,
    createFileTypeIcon
  } = window.PrivateCloudApi;

  const shareCardEl = document.getElementById('share-card');
  const subtitleEl = document.getElementById('share-page-subtitle');
  const loadingEl = document.getElementById('share-loading');
  const errorStateEl = document.getElementById('share-error-state');
  const errorMsgEl = document.getElementById('share-error-message');
  const contentEl = document.getElementById('share-content');

  const iconEl = document.getElementById('share-file-icon');
  const nameEl = document.getElementById('share-file-name');
  const metaEl = document.getElementById('share-file-meta');
  const expiryEl = document.getElementById('share-file-expiry');

  const passwordForm = document.getElementById('share-password-form');
  const passwordInput = document.getElementById('share-password-input');
  const verifyErrorEl = document.getElementById('share-verify-error');
  const verifyBtn = document.getElementById('share-verify-btn');

  const noteViewerEl = document.getElementById('share-note-viewer');
  const noteContentEl = document.getElementById('share-note-content');
  const noteCopyBtn = document.getElementById('share-note-copy-btn');
  const noteDownloadBtn = document.getElementById('share-note-download-btn');

  const downloadBox = document.getElementById('share-download-box');
  const downloadBtn = document.getElementById('share-download-btn');

  let currentNoteText = '';

  function extractToken() {
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts.length === 2 && parts[0] === 's') {
      return decodeURIComponent(parts[1]);
    }
    return '';
  }

  function showPageError(message) {
    loadingEl.classList.add('hidden');
    contentEl.classList.add('hidden');
    errorMsgEl.textContent = message;
    errorStateEl.classList.remove('hidden');
  }

  function renderFileDownloadReady(token) {
    passwordForm.classList.add('hidden');
    noteViewerEl.classList.add('hidden');
    downloadBtn.href = `/api/public/shares/${encodeURIComponent(token)}/download`;
    downloadBox.classList.remove('hidden');
  }

  function renderNoteReady(token, noteText) {
    currentNoteText = String(noteText || '');
    passwordForm.classList.add('hidden');
    downloadBox.classList.add('hidden');
    shareCardEl.classList.add('share-card-wide');
    noteContentEl.textContent = currentNoteText;
    noteDownloadBtn.href = `/api/public/shares/${encodeURIComponent(token)}/download`;
    noteViewerEl.classList.remove('hidden');
  }

  noteCopyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(currentNoteText);
      const prev = noteCopyBtn.textContent;
      noteCopyBtn.textContent = 'คัดลอกข้อความแล้ว';
      setTimeout(() => {
        noteCopyBtn.textContent = prev;
      }, 2000);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(noteContentEl);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      noteCopyBtn.textContent = 'เลือกข้อความแล้ว (กด Ctrl+C)';
    }
  });

  async function loadShare() {
    const token = extractToken();
    if (!token) {
      showPageError('ลิงก์แชร์ไม่ถูกต้อง');
      return;
    }

    try {
      const result = await apiRequest(`/api/public/shares/${encodeURIComponent(token)}`, {
        skipAuthRedirect: true
      });
      const info = result.data;
      const isNote = info.kind === 'note';

      loadingEl.classList.add('hidden');
      contentEl.classList.remove('hidden');

      if (isNote) {
        subtitleEl.textContent = 'ข้อความที่แชร์';
        document.title = `${info.title} — Private Cloud`;
        iconEl.replaceChildren(createFileTypeIcon('txt', 'lg'));
        nameEl.textContent = info.title;
        metaEl.textContent = `${Number(info.charCount || 0).toLocaleString('th-TH')} ตัวอักษร • ${Number(info.lineCount || 0).toLocaleString('th-TH')} บรรทัด • ${formatBytes(info.size)}`;
      } else {
        subtitleEl.textContent = 'ลิงก์ดาวน์โหลดไฟล์';
        document.title = `${info.fileName} — Private Cloud`;
        iconEl.replaceChildren(createFileTypeIcon(info.extension, 'lg'));
        nameEl.textContent = info.fileName;
        const extLabel = info.extension ? info.extension.toUpperCase() : 'ไฟล์';
        metaEl.textContent = `${extLabel} • ${formatBytes(info.size)}`;
      }

      if (info.expiresAt) {
        expiryEl.textContent = `ลิงก์หมดอายุ: ${formatDateTime(info.expiresAt)}`;
        expiryEl.classList.remove('hidden');
      } else {
        expiryEl.classList.add('hidden');
      }

      if (info.requiresPassword && !info.isVerified) {
        await fetchCsrfToken().catch(() => {});
        passwordForm.classList.remove('hidden');
        downloadBox.classList.add('hidden');
        noteViewerEl.classList.add('hidden');
        passwordInput.focus();
      } else if (isNote) {
        renderNoteReady(token, info.content);
      } else {
        renderFileDownloadReady(token);
      }

      passwordForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        verifyErrorEl.classList.add('hidden');
        const password = passwordInput.value;
        if (!password) {
          verifyErrorEl.textContent = 'กรุณากรอกรหัสผ่าน';
          verifyErrorEl.classList.remove('hidden');
          return;
        }

        verifyBtn.disabled = true;
        verifyBtn.textContent = 'กำลังตรวจสอบ...';
        try {
          const verifyRes = await apiRequest(`/api/public/shares/${encodeURIComponent(token)}/verify`, {
            method: 'POST',
            body: { password },
            skipAuthRedirect: true
          });
          if (isNote) {
            renderNoteReady(token, verifyRes.data ? verifyRes.data.content : '');
          } else {
            renderFileDownloadReady(token);
          }
        } catch (err) {
          verifyErrorEl.textContent = err.message || 'รหัสผ่านไม่ถูกต้อง';
          verifyErrorEl.classList.remove('hidden');
          passwordInput.value = '';
          passwordInput.focus();
        } finally {
          verifyBtn.disabled = false;
          verifyBtn.textContent = 'ยืนยันรหัสผ่าน';
        }
      });
    } catch (err) {
      showPageError(err.message || 'ไม่พบลิงก์แชร์หรือข้อมูลไม่สามารถเข้าถึงได้');
    }
  }

  loadShare();
})();
