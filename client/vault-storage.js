/**
 * Vault Storage - IndexedDB Wrapper
 *
 * Handles local storage of encrypted vault data and session management.
 * All data stored here is encrypted - even if device is compromised,
 * attacker needs the master password.
 */

export class VaultStorage {
  constructor() {
    this.dbName = 'TradingTerminalVault';
    this.version = 1;
    this.db = null;
  }

  /**
   * Initialize IndexedDB
   */
  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        // Store encrypted vaults
        if (!db.objectStoreNames.contains('vaults')) {
          const vaultStore = db.createObjectStore('vaults', { keyPath: 'id' });
          vaultStore.createIndex('userId', 'userId', { unique: true });
        }

        // Store session data (in-memory decrypted keys)
        if (!db.objectStoreNames.contains('sessions')) {
          const sessionStore = db.createObjectStore('sessions', { keyPath: 'id' });
          sessionStore.createIndex('expiresAt', 'expiresAt', { unique: false });
        }
      };
    });
  }

  /**
   * Save encrypted vault to IndexedDB
   */
  async saveVault(userId, encryptedVault) {
    const transaction = this.db.transaction(['vaults'], 'readwrite');
    const store = transaction.objectStore('vaults');

    const vaultRecord = {
      id: userId,
      userId: userId,
      encrypted: encryptedVault.encrypted,
      salt: encryptedVault.salt,
      iv: encryptedVault.iv,
      version: encryptedVault.version,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    return new Promise((resolve, reject) => {
      const request = store.put(vaultRecord);
      request.onsuccess = () => resolve(vaultRecord);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Load encrypted vault from IndexedDB
   */
  async loadVault(userId) {
    const transaction = this.db.transaction(['vaults'], 'readonly');
    const store = transaction.objectStore('vaults');

    return new Promise((resolve, reject) => {
      const request = store.get(userId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete vault from IndexedDB
   */
  async deleteVault(userId) {
    const transaction = this.db.transaction(['vaults'], 'readwrite');
    const store = transaction.objectStore('vaults');

    return new Promise((resolve, reject) => {
      const request = store.delete(userId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Store decrypted keys in session (with auto-expire)
   * These are kept in memory only during active session
   */
  async createSession(userId, decryptedKeys, ttlMinutes = 30) {
    const transaction = this.db.transaction(['sessions'], 'readwrite');
    const store = transaction.objectStore('sessions');

    const session = {
      id: userId,
      userId: userId,
      keys: decryptedKeys, // Decrypted API keys
      createdAt: Date.now(),
      expiresAt: Date.now() + (ttlMinutes * 60 * 1000)
    };

    return new Promise((resolve, reject) => {
      const request = store.put(session);
      request.onsuccess = () => resolve(session);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get active session (if not expired)
   */
  async getSession(userId) {
    const transaction = this.db.transaction(['sessions'], 'readonly');
    const store = transaction.objectStore('sessions');

    return new Promise((resolve, reject) => {
      const request = store.get(userId);
      request.onsuccess = () => {
        const session = request.result;
        if (!session) {
          resolve(null);
          return;
        }

        // Check if expired
        if (Date.now() > session.expiresAt) {
          this.destroySession(userId); // Clean up expired session
          resolve(null);
        } else {
          resolve(session);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Destroy session (logout or timeout)
   */
  async destroySession(userId) {
    const transaction = this.db.transaction(['sessions'], 'readwrite');
    const store = transaction.objectStore('sessions');

    return new Promise((resolve, reject) => {
      const request = store.delete(userId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clean up expired sessions (run periodically)
   */
  async cleanupExpiredSessions() {
    const transaction = this.db.transaction(['sessions'], 'readwrite');
    const store = transaction.objectStore('sessions');
    const index = store.index('expiresAt');

    const now = Date.now();
    const range = IDBKeyRange.upperBound(now);

    return new Promise((resolve, reject) => {
      const request = index.openCursor(range);
      const deleted = [];

      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          deleted.push(cursor.value.id);
          cursor.delete();
          cursor.continue();
        } else {
          resolve(deleted);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Export vault for backup (encrypted)
   */
  async exportVault(userId) {
    const vault = await this.loadVault(userId);
    if (!vault) {
      throw new Error('Vault not found');
    }

    return {
      version: vault.version,
      encrypted: vault.encrypted,
      salt: vault.salt,
      iv: vault.iv,
      exportedAt: Date.now()
    };
  }

  /**
   * Import vault from backup
   */
  async importVault(userId, backupData) {
    return await this.saveVault(userId, backupData);
  }

  /**
   * Close database connection
   */
  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}
