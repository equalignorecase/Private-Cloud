'use strict';

require('dotenv').config();
const path = require('path');

const dbPath = path.resolve(process.cwd(), process.env.DATABASE_PATH || './data/private-cloud.sqlite');

module.exports = {
  client: 'better-sqlite3',
  connection: {
    filename: dbPath
  },
  useNullAsDefault: true,
  migrations: {
    directory: path.resolve(__dirname, 'database/migrations')
  },
  pool: {
    afterCreate: (conn, done) => {
      try {
        conn.pragma('foreign_keys = ON');
        conn.pragma('journal_mode = WAL');
        conn.pragma('busy_timeout = 5000');
        done(null, conn);
      } catch (err) {
        done(err, conn);
      }
    }
  }
};
