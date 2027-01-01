'use strict';

(function attachUploadManager(global) {
  const { fetchCsrfToken, formatBytes, extractExtensionFromName, createFileTypeIcon, showToast } = global.PrivateCloudApi;

  class UploadManager {
    constructor(options) {
      this.panelEl = document.getElementById('upload-queue-panel');
      this.titleEl = document.getElementById('upload-queue-title');
      this.listEl = document.getElementById('upload-queue-list');
      this.clearBtn = document.getElementById('clear-finished-uploads-btn');
      this.toggleBtn = document.getElementById('toggle-upload-drawer-btn');

      this.maxConcurrent = options.maxConcurrent || 3;
      this.maxFileSize = options.maxFileSize || 1073741824;
      this.getTargetFolderId = options.getTargetFolderId;
      this.onFileUploaded = options.onFileUploaded;

      this.queue = [];
      this.activeCount = 0;
      this.nextId = 1;
      this.isCollapsed = false;

      this.clearBtn.addEventListener('click', () => this.clearFinished());
      if (this.toggleBtn) {
        this.toggleBtn.addEventListener('click', () => {
          this.isCollapsed = !this.isCollapsed;
          this.syncCollapseState();
        });
      }
    }

    syncCollapseState() {
      this.panelEl.classList.toggle('collapsed', this.isCollapsed);
      if (this.toggleBtn) {
        this.toggleBtn.setAttribute('aria-expanded', this.isCollapsed ? 'false' : 'true');
      }
    }

    setLimits({ maxFileSize, maxConcurrentUploads }) {
      if (maxFileSize) this.maxFileSize = maxFileSize;
      if (maxConcurrentUploads) this.maxConcurrent = maxConcurrentUploads;
    }

    enqueueFiles(fileList, overrideFolderId = undefined) {
      const files = Array.from(fileList || []);
      if (files.length === 0) return;

      const folderId =
        overrideFolderId !== undefined
          ? overrideFolderId
          : this.getTargetFolderId
            ? this.getTargetFolderId()
            : null;

      for (const file of files) {
        const item = {
          id: this.nextId++,
          file,
          folderId,
          status: 'queued', // queued | uploading | completed | error | cancelled
          progress: 0,
          errorMessage: '',
          xhr: null
        };

        if (file.size > this.maxFileSize) {
          item.status = 'error';
          item.errorMessage = `ไฟล์ใหญ่เกินขีดจำกัด (${formatBytes(this.maxFileSize)})`;
        }

        this.queue.unshift(item);
      }

      this.isCollapsed = false;
      this.syncCollapseState();
      this.render();
      this.processQueue();
    }

    processQueue() {
      while (this.activeCount < this.maxConcurrent) {
        const nextItem = this.queue.find((item) => item.status === 'queued');
        if (!nextItem) break;
        this.startUpload(nextItem);
      }
      this.render();
    }

    async startUpload(item) {
      item.status = 'uploading';
      item.progress = 0;
      item.errorMessage = '';
      this.activeCount += 1;
      this.render();

      let csrfToken;
      try {
        csrfToken = await fetchCsrfToken();
      } catch (err) {
        this.activeCount -= 1;
        item.status = 'error';
        item.errorMessage = 'ไม่สามารถรับโทเค็นความปลอดภัยได้';
        this.render();
        this.processQueue();
        return;
      }

      const formData = new FormData();
      if (item.folderId !== null && item.folderId !== undefined) {
        formData.append('folderId', String(item.folderId));
      }
      formData.append('file', item.file, item.file.name);

      const xhr = new XMLHttpRequest();
      item.xhr = xhr;

      xhr.open('POST', '/api/files/upload', true);
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-CSRF-Token', csrfToken);
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          item.progress = Math.min(100, Math.round((event.loaded / event.total) * 100));
          this.updateItemProgressDom(item);
        }
      };

      const finish = (status, errorMessage = '') => {
        if (item.xhr !== xhr) return;
        item.xhr = null;
        this.activeCount = Math.max(0, this.activeCount - 1);
        item.status = status;
        item.errorMessage = errorMessage;
        if (status === 'completed') {
          item.progress = 100;
          if (this.onFileUploaded) this.onFileUploaded();
        }
        this.render();
        this.processQueue();
      };

      xhr.onload = () => {
        let payload = null;
        try {
          payload = JSON.parse(xhr.responseText || '{}');
        } catch {
          payload = null;
        }

        if (xhr.status >= 200 && xhr.status < 300 && payload && payload.success) {
          finish('completed');
        } else {
          const msg =
            (payload && payload.error && payload.error.message) ||
            `อัปโหลดไม่สำเร็จ (HTTP ${xhr.status})`;
          finish('error', msg);
        }
      };

      xhr.onerror = () => {
        finish('error', 'การเชื่อมต่อขัดข้องระหว่างอัปโหลด');
      };

      xhr.onabort = () => {
        finish('cancelled', 'ยกเลิกการอัปโหลดแล้ว');
      };

      xhr.send(formData);
    }

    cancelItem(id) {
      const item = this.queue.find((q) => q.id === id);
      if (!item) return;

      if (item.status === 'queued') {
        item.status = 'cancelled';
        item.errorMessage = 'ยกเลิกการอัปโหลดแล้ว';
        this.render();
      } else if (item.status === 'uploading' && item.xhr) {
        item.xhr.abort();
      }
    }

    retryItem(id) {
      const item = this.queue.find((q) => q.id === id);
      if (!item) return;
      if (item.file.size > this.maxFileSize) {
        showToast('ไม่สามารถอัปโหลดไฟล์ที่มีขนาดเกินกำหนดได้', 'error');
        return;
      }
      item.status = 'queued';
      item.progress = 0;
      item.errorMessage = '';
      this.render();
      this.processQueue();
    }

    clearFinished() {
      this.queue = this.queue.filter(
        (item) => item.status === 'queued' || item.status === 'uploading'
      );
      this.render();
    }

    updateItemProgressDom(item) {
      const bar = this.listEl.querySelector(`[data-progress-bar="${item.id}"]`);
      const pct = this.listEl.querySelector(`[data-progress-pct="${item.id}"]`);
      if (bar) bar.style.width = `${item.progress}%`;
      if (pct) pct.textContent = `${item.progress}%`;
    }

    getStatusLabel(item) {
      switch (item.status) {
        case 'queued':
          return { text: 'รอคิว', cls: 'badge' };
        case 'uploading':
          return { text: `กำลังอัปโหลด ${item.progress}%`, cls: 'badge' };
        case 'completed':
          return { text: 'สำเร็จ', cls: 'badge badge-success' };
        case 'cancelled':
          return { text: 'ยกเลิกแล้ว', cls: 'badge badge-warning' };
        case 'error':
          return { text: 'ล้มเหลว', cls: 'badge badge-error' };
        default:
          return { text: '', cls: 'badge' };
      }
    }

    render() {
      if (this.queue.length === 0) {
        this.panelEl.classList.add('hidden');
        this.listEl.replaceChildren();
        return;
      }

      this.panelEl.classList.remove('hidden');
      const uploading = this.queue.filter((i) => i.status === 'uploading' || i.status === 'queued').length;
      const done = this.queue.filter((i) => i.status === 'completed').length;
      this.titleEl.textContent =
        uploading > 0
          ? `กำลังอัปโหลด (${done}/${this.queue.length} เสร็จแล้ว)`
          : `รายการอัปโหลด (${done}/${this.queue.length} สำเร็จ)`;

      const fragment = document.createDocumentFragment();

      for (const item of this.queue) {
        const row = document.createElement('div');
        row.className = 'upload-item';

        const top = document.createElement('div');
        top.className = 'upload-item-top';

        const info = document.createElement('div');
        info.className = 'upload-item-info';
        info.appendChild(createFileTypeIcon(extractExtensionFromName(item.file.name), 'sm'));

        const textCol = document.createElement('div');
        textCol.className = 'upload-item-text';

        const nameEl = document.createElement('div');
        nameEl.className = 'upload-item-name';
        nameEl.textContent = item.file.name;

        const metaEl = document.createElement('div');
        metaEl.className = 'upload-item-meta';
        metaEl.textContent = item.errorMessage
          ? `${formatBytes(item.file.size)} • ${item.errorMessage}`
          : formatBytes(item.file.size);

        textCol.appendChild(nameEl);
        textCol.appendChild(metaEl);
        info.appendChild(textCol);

        const actions = document.createElement('div');
        actions.className = 'upload-item-actions';

        const statusInfo = this.getStatusLabel(item);
        const badge = document.createElement('span');
        badge.className = statusInfo.cls;
        badge.textContent = statusInfo.text;
        if (item.status === 'uploading') {
          badge.setAttribute('data-progress-pct', String(item.id));
        }
        actions.appendChild(badge);

        if (item.status === 'queued' || item.status === 'uploading') {
          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'btn btn-sm';
          cancelBtn.textContent = 'ยกเลิก';
          cancelBtn.addEventListener('click', () => this.cancelItem(item.id));
          actions.appendChild(cancelBtn);
        } else if (item.status === 'error' || item.status === 'cancelled') {
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'btn btn-sm';
          retryBtn.textContent = 'ลองใหม่';
          retryBtn.addEventListener('click', () => this.retryItem(item.id));
          actions.appendChild(retryBtn);
        }

        top.appendChild(info);
        top.appendChild(actions);
        row.appendChild(top);

        const track = document.createElement('div');
        track.className = 'progress-track';
        const fill = document.createElement('div');
        fill.className = 'progress-fill';
        if (item.status === 'error') fill.classList.add('error');
        if (item.status === 'cancelled') fill.classList.add('warning');
        fill.style.width = `${item.progress}%`;
        fill.setAttribute('data-progress-bar', String(item.id));
        track.appendChild(fill);
        row.appendChild(track);

        fragment.appendChild(row);
      }

      this.listEl.replaceChildren(fragment);
    }
  }

  global.UploadManager = UploadManager;
})(window);
