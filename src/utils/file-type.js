'use strict';

const fs = require('fs/promises');

const DANGEROUS_EXTENSIONS = new Set([
  'html', 'htm', 'xhtml', 'shtml', 'svg', 'svgz', 'xml', 'xsl', 'xslt',
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'swf', 'hta', 'mhtml', 'mht'
]);

const TEXT_PREVIEW_EXTENSIONS = new Set(['txt', 'json', 'csv']);

async function readHeaderBytes(filePath, maxBytes = 512) {
  const handle = await fs.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(maxBytes);
    const { bytesRead } = await handle.read(buffer, 0, maxBytes, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

function detectMagicMime(buf) {
  if (!buf || buf.length === 0) return null;

  // JPEG: FF D8 FF
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // GIF: GIF87a or GIF89a
  if (buf.length >= 6) {
    const sig6 = buf.subarray(0, 6).toString('ascii');
    if (sig6 === 'GIF87a' || sig6 === 'GIF89a') {
      return 'image/gif';
    }
  }
  // RIFF container: WebP or WAV
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF') {
    const sub = buf.subarray(8, 12).toString('ascii');
    if (sub === 'WEBP') return 'image/webp';
    if (sub === 'WAVE') return 'audio/wav';
  }
  // PDF: %PDF-
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  // MP4: ftyp at offset 4
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'video/mp4';
  }
  // WebM / EBML: 1A 45 DF A3
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return 'video/webm';
  }
  // MP3: ID3 tag or MPEG frame sync
  if (buf.length >= 3 && buf.subarray(0, 3).toString('ascii') === 'ID3') {
    return 'audio/mpeg';
  }
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] === 0xfb || buf[1] === 0xf3 || buf[1] === 0xf2)) {
    return 'audio/mpeg';
  }

  return null;
}

function looksLikeActiveMarkup(buf) {
  if (!buf || buf.length === 0) return false;
  const sample = buf.toString('utf8').trimStart().toLowerCase();
  return (
    sample.startsWith('<!doctype html') ||
    sample.startsWith('<html') ||
    sample.startsWith('<svg') ||
    sample.startsWith('<script') ||
    sample.includes('<script') ||
    (sample.startsWith('<?xml') && sample.includes('<svg'))
  );
}

function isMostlyText(buf) {
  if (!buf || buf.length === 0) return true;
  // Reject NUL bytes (binary indicator)
  for (let i = 0; i < buf.length; i += 1) {
    if (buf[i] === 0x00) return false;
  }
  return true;
}

async function inspectFileType(filePath, extension) {
  const ext = (extension || '').toLowerCase();
  const header = await readHeaderBytes(filePath, 512);
  const magicMime = detectMagicMime(header);

  if (DANGEROUS_EXTENSIONS.has(ext) || looksLikeActiveMarkup(header)) {
    // Allow plain text preview ONLY for .txt/.json/.csv because we serve as text/plain + nosniff
    if (TEXT_PREVIEW_EXTENSIONS.has(ext) && isMostlyText(header)) {
      return {
        mimeType: ext === 'json' ? 'application/json' : ext === 'csv' ? 'text/csv' : 'text/plain',
        previewKind: 'text'
      };
    }
    return {
      mimeType: 'application/octet-stream',
      previewKind: 'none'
    };
  }

  if (magicMime) {
    if (magicMime.startsWith('image/')) {
      return { mimeType: magicMime, previewKind: 'image' };
    }
    if (magicMime === 'application/pdf') {
      return { mimeType: 'application/pdf', previewKind: 'pdf' };
    }
    if (magicMime === 'video/mp4' || magicMime === 'video/webm') {
      return { mimeType: magicMime, previewKind: 'video' };
    }
    if (magicMime === 'audio/mpeg' || magicMime === 'audio/wav') {
      return { mimeType: magicMime, previewKind: 'audio' };
    }
  }

  if (TEXT_PREVIEW_EXTENSIONS.has(ext) && isMostlyText(header)) {
    const textMime = ext === 'json' ? 'application/json' : ext === 'csv' ? 'text/csv' : 'text/plain';
    return { mimeType: textMime, previewKind: 'text' };
  }

  return {
    mimeType: 'application/octet-stream',
    previewKind: 'none'
  };
}

function getPreviewKindFromMetadata(mimeType, extension) {
  const ext = (extension || '').toLowerCase();
  if (DANGEROUS_EXTENSIONS.has(ext)) return 'none';
  if (mimeType === 'image/jpeg' || mimeType === 'image/png' || mimeType === 'image/gif' || mimeType === 'image/webp') {
    return 'image';
  }
  if (mimeType === 'application/pdf') return 'pdf';
  if (mimeType === 'video/mp4' || mimeType === 'video/webm') return 'video';
  if (mimeType === 'audio/mpeg' || mimeType === 'audio/wav') return 'audio';
  if (TEXT_PREVIEW_EXTENSIONS.has(ext) && (mimeType === 'text/plain' || mimeType === 'application/json' || mimeType === 'text/csv')) {
    return 'text';
  }
  return 'none';
}

module.exports = {
  inspectFileType,
  getPreviewKindFromMetadata,
  DANGEROUS_EXTENSIONS
};
