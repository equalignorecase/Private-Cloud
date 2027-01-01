'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');

const config = require('./config/env');
const db = require('./config/database');
const SqliteSessionStore = require('./config/session-store');
const { generalApiRateLimiter } = require('./middleware/rate-limit');
const { notFoundHandler, errorHandler } = require('./middleware/error');

const systemRoutes = require('./routes/system.routes');
const fileRoutes = require('./routes/file.routes');
const folderRoutes = require('./routes/folder.routes');
const searchRoutes = require('./routes/search.routes');
const shareRoutes = require('./routes/share.routes');
const publicRoutes = require('./routes/public.routes');
const storageRoutes = require('./routes/storage.routes');
const noteRoutes = require('./routes/note.routes');

function createApp() {
  const app = express();
  const sessionStore = new SqliteSessionStore(db, {
    tableName: 'sessions',
    defaultTtlMs: config.sessionMaxAgeMs
  });

  app.disable('x-powered-by');
  if (config.trustProxy) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          mediaSrc: ["'self'", 'blob:'],
          objectSrc: ["'self'"],
          frameSrc: ["'self'"],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'self'"],
          baseUri: ["'self'"]
        }
      },
      crossOriginEmbedderPolicy: false
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));

  app.use(
    session({
      name: 'private_cloud.sid',
      secret: config.sessionSecret,
      store: sessionStore,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.cookieSecure,
        maxAge: config.sessionMaxAgeMs,
        path: '/'
      }
    })
  );

  // Serve only static frontend assets (CSS, JS, assets) — never storage or raw protected views
  const publicDir = path.resolve(__dirname, '../public');
  const viewsDir = path.resolve(__dirname, '../views');

  app.use('/css', express.static(path.join(publicDir, 'css'), { maxAge: config.isProduction ? '1d' : 0 }));
  app.use('/js', express.static(path.join(publicDir, 'js'), { maxAge: config.isProduction ? '1d' : 0 }));
  app.use('/assets', express.static(path.join(publicDir, 'assets'), { maxAge: config.isProduction ? '1d' : 0 }));

  // Page routes (SPA History API fallback for Dashboard routes)
  app.get(['/', '/notes', '/recent', '/shared', '/storage', '/search', '/folder', '/folder/*'], (req, res) => {
    res.sendFile(path.join(viewsDir, 'dashboard.html'));
  });

  app.get('/s/:token', (req, res) => {
    res.sendFile(path.join(publicDir, 'share.html'));
  });

  // API routes
  app.use('/api', generalApiRateLimiter);
  app.use('/api/system', systemRoutes);
  app.use('/api/files', fileRoutes);
  app.use('/api/folders', folderRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/shares', shareRoutes);
  app.use('/api/public/shares', publicRoutes);
  app.use('/api/storage', storageRoutes);
  app.use('/api/notes', noteRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, sessionStore };
}

module.exports = {
  createApp
};
