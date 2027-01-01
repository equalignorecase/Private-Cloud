# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Owner (primary user):** A single personal owner managing private files on a self-hosted machine via desktop, tablet, or mobile browser. No login screen is used on the dashboard (assumed to run on localhost, trusted LAN, or behind an external proxy/VPN).
- **Guest (secondary user):** External recipients who receive a public share link (`/s/{token}`) to inspect basic file metadata and download an authorized file without creating an account.

## Product Purpose

Private Cloud is a lightweight, self-hosted personal file storage and sharing web application. It lets one owner upload, organize, search, preview, expire, and selectively share local files up to 1 GB each without relying on external cloud storage, accounts, or subscriptions. Success means effortless everyday file handling (Windows-style view switching and direct drag-and-drop into folders) combined with reliable, safe public link sharing.

## Positioning

A minimal, zero-bloat, single-user self-hosted file tool built purely on local filesystem storage, SQLite, and vanilla web standards—fast, private, easy to back up, and free from multi-user SaaS overhead.

## Operating Context

- Self-hosted on the owner's computer or home server (`Node.js` + `Express` + `SQLite`), accessed via `localhost`, LAN, or behind HTTPS reverse proxy / secure tunnel (inferred from `p.md` and `README.md`).
- Used primarily in Thai (`ภาษาไทย`) across desktop and mobile screens.
- Daily workflows include uploading single or multiple files (drag & drop onto page or directly onto folders/breadcrumbs/sidebar), browsing folders in 4 Windows-style modes (`Details`, `List`, `Medium Icons`, `Large Icons`), searching Thai filenames and file extensions, previewing media/documents in-browser, setting automatic file expiration, and generating password- or expiry-protected share links.

## Capabilities and Constraints

- **Confirmed capabilities:**
  - Direct dashboard access at `/` with no login flow.
  - Disk-streamed uploads up to 1 GB (`1,073,741,824` bytes) per file, max 3 concurrent XHR uploads with live percentage progress, cancel, and retry.
  - Logical nested folders in SQLite, breadcrumb navigation, recursive folder deletion with confirmation, and drag-and-drop moving/uploading into folders, breadcrumbs, and root sidebar item.
  - Thai and extension search with debounce and pagination.
  - Safe in-browser preview for images (`JPG/JPEG/PNG/GIF/WebP`), `PDF`, video (`MP4/WebM`), audio (`MP3/WAV`) with HTTP Range requests, and plain text (`TXT/JSON/CSV`); active/unsafe files (`HTML/SVG/JS`) are forced to download as `attachment`.
  - Public share links (`/s/{token}`) with high-entropy tokens, optional `bcrypt` password verification bound to session, optional link expiration separate from file expiration, toggle on/off, regenerate, and revoke.
  - Automatic file expiration cleanup via `node-cron` every 5 minutes and on startup.
  - Real disk storage usage and low-space warnings (`GET /api/storage/info`).
- **Technical constraints:**
  - Frontend must remain Vanilla HTML5, CSS3, and JavaScript (no React, Vue, Angular, Next.js, TypeScript, jQuery, or frontend frameworks).
  - Strict Content Security Policy (`script-src 'self'`, `style-src 'self'`, no inline scripts/styles, no `innerHTML` with user data).
  - UI language is Thai (`ภาษาไทย`).
  - Backend uses Express.js, SQLite + Knex.js, local disk (`data/storage/`, `data/temp/`), and persistent SQLite sessions.
  - Out of scope: multi-user accounts, registration, billing, OAuth, chat, online document editing, file versioning, external cloud storage, AI features, resumable chunked uploads.
- **Open / inferred details:**
  - Exact deployment topology (localhost-only vs LAN vs external tunnel) and primary daily focus (organizing vs sharing) were skipped during setup and inferred from repository documentation (`p.md`, `README.md`).

## Brand Commitments

- Product name: **Private Cloud**.
- Language & voice: Clear, concise Thai (`ภาษาไทย`) suitable for a practical personal utility tool rather than a marketing website.

## Evidence on Hand

- Requirements specification: `p.md`
- Deployment & operations guide: `README.md`
- Working frontend views and scripts: `views/dashboard.html`, `public/share.html`, `public/css/style.css`, `public/js/api.js`, `public/js/dashboard.js`, `public/js/upload.js`, `public/js/share.js`
- Automated integration test suite: `tests/app.test.js`

## Product Principles

1. **Security first:** Protect storage paths, prevent XSS/CSRF/path traversal, and validate real file signatures before preview.
2. **Immediate utility:** Every common file action (browse, organize, upload, preview, share) should take as few clicks as possible.
3. **Predictable simplicity:** Favor familiar desktop file-manager patterns (Windows-style views, drag-and-drop folders) over novel or decorative UI chrome.
4. **Local durability:** Keep files and metadata consistent on local disk and SQLite, with zero external runtime dependencies.

## Accessibility & Inclusion

- Keyboard navigation and visible focus states across interactive controls, folder items, and dialogs.
- Responsive usability across Desktop, Tablet, and Mobile viewports.
