'use strict';

const CachedManager = require('./CachedManager');
const Session = require('../structures/Session');

/**
 * Manages API methods for users and stores their cache.
 * @extends {CachedManager}
 */
class SessionManager extends CachedManager {
  constructor(client, iterable) {
    super(client, Session, iterable);

    /**
     * The current session ID hash of the client.
     * @type {string}
     */
    this.currentSessionIdHash = null;
  }
  /**
   * The cache of Sessions
   * @type {Collection<string, Session>}
   * @name SessionManager#cache
   */

  /**
   * Fetch all sessions of the client.
   * @returns {Promise<Collection<string, Session>>}
   */
  fetch() {
    return this.client.api.auth.sessions.get().then(data => {
      const allData = data.user_sessions;
      this.cache.clear();
      for (const session of allData) {
        this._add(session, true, { id: session.id_hash });
      }
      return this.cache;
    });
  }

  /**
   * Logout all client (remote).
   * @returns {Promise<void>}
   */
  async logoutAllDevices() {
    const hashes = this.cache.map(session => session.id);
    if (!hashes.length) return;
    for (let i = 0; i < hashes.length; i += 64) {
      // eslint-disable-next-line no-await-in-loop
      await this.client.api.auth.sessions.logout.post({
        data: {
          session_id_hashes: hashes.slice(i, i + 64),
        },
      });
    }
  }

  /**
   * Get the current session of the client.
   * You must call `fetch()` first to populate the cache.
   * @type {?Session}
   */
  get currentSession() {
    if (!this.currentSessionIdHash) {
      return null;
    }
    return this.cache.get(this.currentSessionIdHash) || null;
  }
}

module.exports = SessionManager;
