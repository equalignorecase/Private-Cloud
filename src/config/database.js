'use strict';

const knex = require('knex');
const path = require('path');
const config = require('./env');

const db = knex({
  client: 'better-sqlite3',
  connection: {
    filename: config.databasePath
  },
  useNullAsDefault: true,
  migrations: {
    directory: path.resolve(__dirname, '../../database/migrations')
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
});

module.exports = db;
