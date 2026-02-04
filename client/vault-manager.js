/**
 * Vault Manager - High-Level API
 *
 * Orchestrates vault operations and provides simple interface
 * for the rest of the application.
 */

import { CryptoVault } from './crypto-vault.js';
import { VaultStorage } from './vault-storage.js';

export class VaultManager {
  constructor() {
    this.storage = new VaultStorage();
    this.currentUserId = null;
    this.sessionCheckInterval = null;
  }

  /**
   * Initialize vault system
   */
  async init() {
    await this.storage.init();
    this.startSessionMonitoring();
  }

  /**
   * Create new vault with API keys
   */
  async createVault(userId, masterPassword, apiKeys) {
    // Validate API keys structure
    this.validateApiKeys(apiKeys);

    // Encrypt the keys
    const encryptedVault = await CryptoVault.encrypt(masterPassword, apiKeys);

    // Save to local storage
    await this.storage.saveVault(userId, encryptedVault);

    // Create session
    await this.storage.createSession(userId, apiKeys);
    this.currentUserId = userId;

    return {
      success: true,
      message: 'Vault created successfully'
    };
  }

  /**
   * Unlock vault with password
   */
  async unlockVault(userId, masterPassword) {
    // Check if already unlocked
    const existingSession = await this.storage.getSession(userId);
    if (existingSession) {
      this.currentUserId = userId;
      return {
        success: true,
        message: 'Vault already unlocked',
        keys: existingSession.keys
      };
    }

    // Load encrypted vault
    const vault = await this.storage.loadVault(userId);
    if (!vault) {
      throw new Error('Vault not found. Please create a vault first.');
    }

    // Decrypt with password
    const decryptedKeys = await CryptoVault.decrypt(masterPassword, vault);

    // Create session
    await this.storage.createSession(userId, decryptedKeys);
    this.currentUserId = userId;

    return {
      success: true,
      message: 'Vault unlocked successfully',
      keys: decryptedKeys
    };
  }

  /**
   * Lock vault (destroy session)
   */
  async lockVault(userId) {
    await this.storage.destroySession(userId);
    if (this.currentUserId === userId) {
      this.currentUserId = null;
    }

    return {
      success: true,
      message: 'Vault locked'
    };
  }

  /**
   * Get API keys for specific exchange (requires unlocked vault)
   */
  async getExchangeKeys(userId, exchangeName) {
    const session = await this.storage.getSession(userId);
    if (!session) {
      throw new Error('Vault is locked. Please unlock first.');
    }

    const keys = session.keys[exchangeName];
    if (!keys) {
      throw new Error(`No keys found for exchange: ${exchangeName}`);
    }

    return keys;
  }

  /**
   * Add or update keys for an exchange
   */
  async updateExchangeKeys(userId, masterPassword, exchangeName, newKeys) {
    // Load and decrypt vault
    const vault = await this.storage.loadVault(userId);
    if (!vault) {
      throw new Error('Vault not found');
    }

    const decryptedKeys = await CryptoVault.decrypt(masterPassword, vault);

    // Update keys
    decryptedKeys[exchangeName] = newKeys;

    // Re-encrypt and save
    const encryptedVault = await CryptoVault.encrypt(masterPassword, decryptedKeys);
    await this.storage.saveVault(userId, encryptedVault);

    // Update session if exists
    const session = await this.storage.getSession(userId);
    if (session) {
      await this.storage.createSession(userId, decryptedKeys);
    }

    return {
      success: true,
      message: `Keys updated for ${exchangeName}`
    };
  }

  /**
   * Remove keys for an exchange
   */
  async removeExchangeKeys(userId, masterPassword, exchangeName) {
    const vault = await this.storage.loadVault(userId);
    if (!vault) {
      throw new Error('Vault not found');
    }

    const decryptedKeys = await CryptoVault.decrypt(masterPassword, vault);

    // Remove keys
    delete decryptedKeys[exchangeName];

    // Re-encrypt and save
    const encryptedVault = await CryptoVault.encrypt(masterPassword, decryptedKeys);
    await this.storage.saveVault(userId, encryptedVault);

    // Update session
    const session = await this.storage.getSession(userId);
    if (session) {
      await this.storage.createSession(userId, decryptedKeys);
    }

    return {
      success: true,
      message: `Keys removed for ${exchangeName}`
    };
  }

  /**
   * Change master password
   */
  async changeMasterPassword(userId, oldPassword, newPassword) {
    const vault = await this.storage.loadVault(userId);
    if (!vault) {
      throw new Error('Vault not found');
    }

    // Change password
    const newVault = await CryptoVault.changePassword(oldPassword, newPassword, vault);

    // Save updated vault
    await this.storage.saveVault(userId, newVault);

    return {
      success: true,
      message: 'Master password changed successfully'
    };
  }

  /**
   * Check if vault exists for user
   */
  async hasVault(userId) {
    const vault = await this.storage.loadVault(userId);
    return vault !== null;
  }

  /**
   * Check if vault is currently unlocked
   */
  async isUnlocked(userId) {
    const session = await this.storage.getSession(userId);
    return session !== null;
  }

  /**
   * Get list of configured exchanges
   */
  async getConfiguredExchanges(userId) {
    const session = await this.storage.getSession(userId);
    if (!session) {
      throw new Error('Vault is locked');
    }

    return Object.keys(session.keys);
  }

  /**
   * Export vault for backup
   */
  async exportVault(userId, masterPassword) {
    // Verify password first
    const vault = await this.storage.loadVault(userId);
    if (!vault) {
      throw new Error('Vault not found');
    }

    const isValid = await CryptoVault.verifyPassword(masterPassword, vault);
    if (!isValid) {
      throw new Error('Invalid password');
    }

    return await this.storage.exportVault(userId);
  }

  /**
   * Import vault from backup
   */
  async importVault(userId, backupData, masterPassword) {
    // Verify password works with backup
    const isValid = await CryptoVault.verifyPassword(masterPassword, backupData);
    if (!isValid) {
      throw new Error('Invalid password for backup');
    }

    return await this.storage.importVault(userId, backupData);
  }

  /**
   * Validate API keys structure
   */
  validateApiKeys(apiKeys) {
    if (typeof apiKeys !== 'object' || apiKeys === null) {
      throw new Error('API keys must be an object');
    }

    for (const [exchange, keys] of Object.entries(apiKeys)) {
      if (!keys.apiKey || !keys.secret) {
        throw new Error(`Invalid keys for ${exchange}: apiKey and secret required`);
      }
    }
  }

  /**
   * Start monitoring sessions for auto-lock
   */
  startSessionMonitoring() {
    // Check every minute for expired sessions
    this.sessionCheckInterval = setInterval(async () => {
      try {
        await this.storage.cleanupExpiredSessions();
      } catch (error) {
        console.error('Session cleanup error:', error);
      }
    }, 60000); // 1 minute
  }

  /**
   * Stop session monitoring
   */
  stopSessionMonitoring() {
    if (this.sessionCheckInterval) {
      clearInterval(this.sessionCheckInterval);
      this.sessionCheckInterval = null;
    }
  }

  /**
   * Cleanup and close
   */
  async destroy() {
    this.stopSessionMonitoring();
    this.storage.close();
  }
}

// Singleton instance
let instance = null;

export function getVaultManager() {
  if (!instance) {
    instance = new VaultManager();
  }
  return instance;
}
