'use strict';

const session = require('express-session');

class SqliteSessionStore extends session.Store {
  constructor(db, options = {}) {
    super();
    this.db = db;
    this.tableName = options.tableName || 'sessions';
    this.defaultTtlMs = options.defaultTtlMs || 7 * 24 * 60 * 60 * 1000;
  }

  getExpiration(sess) {
    if (sess && sess.cookie && sess.cookie.expires) {
      return new Date(sess.cookie.expires).getTime();
    }
    if (sess && sess.cookie && typeof sess.cookie.maxAge === 'number') {
      return Date.now() + sess.cookie.maxAge;
    }
    return Date.now() + this.defaultTtlMs;
  }

  get(sid, callback) {
    this.db(this.tableName)
      .where({ sid })
      .first()
      .then((row) => {
        if (!row) return callback(null, null);
        if (row.expired <= Date.now()) {
          return this.destroy(sid, () => callback(null, null));
        }
        try {
          const parsed = JSON.parse(row.sess);
          return callback(null, parsed);
        } catch (err) {
          return callback(err);
        }
      })
      .catch((err) => callback(err));
  }

  set(sid, sess, callback) {
    const expired = this.getExpiration(sess);
    const serialized = JSON.stringify(sess);

    this.db(this.tableName)
      .insert({ sid, sess: serialized, expired })
      .onConflict('sid')
      .merge({ sess: serialized, expired })
      .then(() => callback && callback(null))
      .catch((err) => callback && callback(err));
  }

  destroy(sid, callback) {
    this.db(this.tableName)
      .where({ sid })
      .del()
      .then(() => callback && callback(null))
      .catch((err) => callback && callback(err));
  }

  touch(sid, sess, callback) {
    const expired = this.getExpiration(sess);
    this.db(this.tableName)
      .where({ sid })
      .update({ expired })
      .then(() => callback && callback(null))
      .catch((err) => callback && callback(err));
  }

  async pruneExpired() {
    await this.db(this.tableName).where('expired', '<=', Date.now()).del();
  }
}

module.exports = SqliteSessionStore;
