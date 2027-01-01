'use strict';

(function attachApiHelpers(global) {
  let cachedCsrfToken = null;

  async function fetchCsrfToken(forceRefresh = false) {
    if (cachedCsrfToken && !forceRefresh) {
      return cachedCsrfToken;
    }
    const res = await fetch('/api/system/csrf', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    });
    const payload = await res.json();
    if (!res.ok || !payload.success || !payload.data || !payload.data.csrfToken) {
      throw new Error('ไม่สามารถเริ่มต้นโทเค็นความปลอดภัยได้');
    }
    cachedCsrfToken = payload.data.csrfToken;
    return cachedCsrfToken;
  }

  function setCsrfToken(token) {
    cachedCsrfToken = token || null;
  }

  async function apiRequest(url, options = {}, retried = false) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = {
      Accept: 'application/json',
      ...(options.headers || {})
    };

    const isStateChanging = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    if (isStateChanging) {
      const token = await fetchCsrfToken();
      headers['X-CSRF-Token'] = token;
    }

    let body = options.body;
    if (body && typeof body === 'object' && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    const res = await fetch(url, {
      ...options,
      method,
      headers,
      body,
      credentials: 'same-origin'
    });

    let payload = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await res.json();
    }

    if (res.status === 403 && payload && payload.error && payload.error.code === 'CSRF_INVALID' && !retried) {
      await fetchCsrfToken(true);
      return apiRequest(url, options, true);
    }

    if (!res.ok) {
      const message =
        (payload && payload.error && payload.error.message) ||
        `เกิดข้อผิดพลาด (HTTP ${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      err.code = payload && payload.error ? payload.error.code : 'REQUEST_FAILED';
      throw err;
    }

    return payload;
  }

  function formatBytes(bytes) {
    const num = Number(bytes) || 0;
    if (num === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const idx = Math.min(units.length - 1, Math.floor(Math.log(num) / Math.log(1024)));
    const value = num / Math.pow(1024, idx);
    return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[idx]}`;
  }

  function formatDateTime(isoString) {
    if (!isoString) return '-';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '-';
    return new Intl.DateTimeFormat('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  }

  function toLocalDateTimeInputValue(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function createSvgIcon(name, sizeClass = '') {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', sizeClass ? `icon ${sizeClass}` : 'icon');
    svg.setAttribute('aria-hidden', 'true');

    const paths = {
      folder: ['M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'],
      file: ['M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z', 'M14 2v6h6'],
      image: ['M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z', 'M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', 'm21 15-5-5L5 21'],
      video: ['m22 8-6 4 6 4V8Z', 'M14 6H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2z'],
      audio: ['M9 18V5l12-2v13', 'M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M18 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
      pdf: ['M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z', 'M14 2v6h6', 'M8 13h8', 'M8 17h5'],
      text: ['M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z', 'M14 2v6h6', 'M8 13h8', 'M8 17h8', 'M8 9h2'],
      more: ['M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z', 'M19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z', 'M5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'],
      eye: ['M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'],
      download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
      share: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
      edit: ['M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'],
      move: ['M5 12h14', 'm12 5 7 7-7 7'],
      clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2'],
      trash: ['M3 6h18', 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6', 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2'],
      lock: ['M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2z', 'M7 11V7a5 5 0 0 1 10 0v4'],
      copy: ['M8 8h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V8Z', 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2'],
      upload: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M17 8l-5-5-5 5', 'M12 3v12'],
      folderPlus: ['M12 10v6', 'M9 13h6', 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'],
      refresh: ['M21 12a9 9 0 1 1-2.64-6.36', 'M21 3v6h-6'],
      pin: ['M12 17v5', 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z']
    };

    const list = paths[name] || paths.file;
    for (const d of list) {
      const p = document.createElementNS(svgNS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    return svg;
  }

  const FILE_ICON_THEMES = {
    pdf: { badge: '#DC2626', fold: '#FEE2E2', border: '#E5E7EB' },
    doc: { badge: '#2563EB', fold: '#DBEAFE', border: '#E5E7EB' },
    sheet: { badge: '#16A34A', fold: '#DCFCE7', border: '#E5E7EB' },
    slide: { badge: '#EA580C', fold: '#FFEDD5', border: '#E5E7EB' },
    image: { badge: '#0284C7', fold: '#E0F2FE', border: '#E5E7EB' },
    video: { badge: '#7C3AED', fold: '#EDE9FE', border: '#E5E7EB' },
    audio: { badge: '#DB2777', fold: '#FCE7F3', border: '#E5E7EB' },
    archive: { badge: '#D97706', fold: '#FEF3C7', border: '#E5E7EB' },
    exec: { badge: '#334155', fold: '#E2E8F0', border: '#CBD5E1' },
    code: { badge: '#0D9488', fold: '#CCFBF1', border: '#E5E7EB' },
    other: { badge: '#64748B', fold: '#F1F5F9', border: '#E5E7EB' }
  };

  const EXT_TO_THEME = {
    pdf: 'pdf',
    doc: 'doc', docx: 'doc', odt: 'doc', rtf: 'doc', txt: 'doc', md: 'doc', pages: 'doc',
    xls: 'sheet', xlsx: 'sheet', ods: 'sheet', csv: 'sheet', numbers: 'sheet', tsv: 'sheet',
    ppt: 'slide', pptx: 'slide', odp: 'slide', key: 'slide',
    jpg: 'image', jpeg: 'image', png: 'image', gif: 'image', webp: 'image',
    svg: 'image', bmp: 'image', ico: 'image', heic: 'image', heif: 'image', avif: 'image', tiff: 'image',
    mp4: 'video', webm: 'video', mkv: 'video', mov: 'video', avi: 'video', m4v: 'video', flv: 'video', wmv: 'video',
    mp3: 'audio', wav: 'audio', flac: 'audio', ogg: 'audio', m4a: 'audio', aac: 'audio', opus: 'audio', wma: 'audio',
    zip: 'archive', rar: 'archive', '7z': 'archive', tar: 'archive', gz: 'archive', tgz: 'archive', bz2: 'archive', xz: 'archive',
    exe: 'exec', msi: 'exec', dmg: 'exec', pkg: 'exec', apk: 'exec', deb: 'exec', rpm: 'exec',
    app: 'exec', bat: 'exec', cmd: 'exec', sh: 'exec', bin: 'exec', iso: 'exec', appimage: 'exec',
    json: 'code', js: 'code', mjs: 'code', cjs: 'code', ts: 'code', tsx: 'code', jsx: 'code',
    html: 'code', htm: 'code', css: 'code', scss: 'code', xml: 'code', yaml: 'code', yml: 'code',
    py: 'code', sql: 'code', go: 'code', rs: 'code', java: 'code', c: 'code', cpp: 'code', php: 'code', rb: 'code',
    env: 'code', log: 'code', ini: 'code', toml: 'code', conf: 'code'
  };

  function extractExtensionFromName(filename) {
    const raw = String(filename || '').trim();
    const idx = raw.lastIndexOf('.');
    if (idx <= 0 || idx >= raw.length - 1) return '';
    return raw.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function createFileTypeIcon(extension, size = 'md') {
    const svgNS = 'http://www.w3.org/2000/svg';
    const ext = String(extension || '').trim().replace(/^\./, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const themeKey = EXT_TO_THEME[ext] || 'other';
    const theme = FILE_ICON_THEMES[themeKey];
    const label = ext ? ext.toUpperCase().slice(0, 4) : 'FILE';

    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 36 36');
    svg.setAttribute('class', `file-type-icon file-type-icon-${size}`);
    svg.setAttribute('aria-hidden', 'true');

    // White folded-corner sheet
    const body = document.createElementNS(svgNS, 'path');
    body.setAttribute('d', 'M7 3h14.5L29 10.5V31a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z');
    body.setAttribute('fill', '#FFFFFF');
    body.setAttribute('stroke', theme.border);
    body.setAttribute('stroke-width', '1.4');
    body.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(body);

    // Folded corner fill
    const foldFill = document.createElementNS(svgNS, 'path');
    foldFill.setAttribute('d', 'M21.5 3v5.5a2 2 0 0 0 2 2H29L21.5 3Z');
    foldFill.setAttribute('fill', theme.fold);
    svg.appendChild(foldFill);

    // Folded corner crease
    const foldLine = document.createElementNS(svgNS, 'path');
    foldLine.setAttribute('d', 'M21.5 3v5.5a2 2 0 0 0 2 2H29');
    foldLine.setAttribute('fill', 'none');
    foldLine.setAttribute('stroke', theme.border);
    foldLine.setAttribute('stroke-width', '1.4');
    foldLine.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(foldLine);

    // Extension badge pill
    const pill = document.createElementNS(svgNS, 'rect');
    pill.setAttribute('x', '2.5');
    pill.setAttribute('y', '16.5');
    pill.setAttribute('width', '31');
    pill.setAttribute('height', '12');
    pill.setAttribute('rx', '2.5');
    pill.setAttribute('fill', theme.badge);
    svg.appendChild(pill);

    // Extension label text (created with textContent for XSS safety)
    const text = document.createElementNS(svgNS, 'text');
    text.setAttribute('x', '18');
    text.setAttribute('y', '22.8');
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'central');
    text.setAttribute('fill', '#FFFFFF');
    text.setAttribute('font-family', '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif');
    text.setAttribute('font-weight', '700');
    text.setAttribute('font-size', label.length >= 4 ? '6.9' : '8.2');
    text.setAttribute('letter-spacing', label.length >= 4 ? '0.15' : '0.35');
    text.textContent = label;
    svg.appendChild(text);

    return svg;
  }

  function createFolderIcon(size = 'md') {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 36 36');
    svg.setAttribute('class', `file-type-icon file-type-icon-${size}`);
    svg.setAttribute('aria-hidden', 'true');

    // Back tab
    const back = document.createElementNS(svgNS, 'path');
    back.setAttribute('d', 'M4 8.5a2.5 2.5 0 0 1 2.5-2.5h7.2a2.5 2.5 0 0 1 1.9.9l1.8 2.1H29.5A2.5 2.5 0 0 1 32 11.5v16a2.5 2.5 0 0 1-2.5 2.5h-23A2.5 2.5 0 0 1 4 27.5v-19Z');
    back.setAttribute('fill', '#FDE68A');
    back.setAttribute('stroke', '#D97706');
    back.setAttribute('stroke-width', '1.4');
    back.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(back);

    // Front flap
    const front = document.createElementNS(svgNS, 'path');
    front.setAttribute('d', 'M4 13.5a2 2 0 0 1 2-2h24a2 2 0 0 1 2 2v14a2.5 2.5 0 0 1-2.5 2.5h-23A2.5 2.5 0 0 1 4 27.5v-14Z');
    front.setAttribute('fill', '#FEF3C7');
    front.setAttribute('stroke', '#D97706');
    front.setAttribute('stroke-width', '1.4');
    front.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(front);

    return svg;
  }

  function showToast(message, type = 'default') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = type === 'default' ? 'toast' : `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3400);
  }

  global.PrivateCloudApi = {
    fetchCsrfToken,
    setCsrfToken,
    apiRequest,
    formatBytes,
    formatDateTime,
    toLocalDateTimeInputValue,
    createSvgIcon,
    extractExtensionFromName,
    createFileTypeIcon,
    createFolderIcon,
    showToast
  };
})(window);
