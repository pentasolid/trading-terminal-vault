/**
 * Encrypted Vault - Core Cryptography Module
 *
 * This module handles all encryption/decryption operations for API keys.
 * Master password NEVER leaves the client.
 */

export class CryptoVault {
  /**
   * Derives an encryption key from user's master password
   * Uses PBKDF2 with high iteration count for security
   */
  static async deriveKey(masterPassword, salt) {
    const encoder = new TextEncoder();
    const passwordBuffer = encoder.encode(masterPassword);

    // Import password as key material
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      passwordBuffer,
      'PBKDF2',
      false,
      ['deriveBits', 'deriveKey']
    );

    // Derive AES key using PBKDF2
    return await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: 100000, // High iteration count for security
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  /**
   * Encrypts API keys with user's master password
   * Returns encrypted blob that server can store safely
   */
  static async encrypt(masterPassword, apiKeysData) {
    // Generate random salt and IV
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));

    // Derive encryption key
    const key = await this.deriveKey(masterPassword, salt);

    // Encrypt the data
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(JSON.stringify(apiKeysData));

    const encryptedBuffer = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv
      },
      key,
      dataBuffer
    );

    // Return all components needed for decryption
    return {
      encrypted: this.bufferToBase64(encryptedBuffer),
      salt: this.bufferToBase64(salt),
      iv: this.bufferToBase64(iv),
      version: 1 // For future algorithm upgrades
    };
  }

  /**
   * Decrypts API keys using user's master password
   * Throws error if password is wrong
   */
  static async decrypt(masterPassword, vaultData) {
    try {
      // Convert base64 back to buffers
      const salt = this.base64ToBuffer(vaultData.salt);
      const iv = this.base64ToBuffer(vaultData.iv);
      const encrypted = this.base64ToBuffer(vaultData.encrypted);

      // Derive decryption key
      const key = await this.deriveKey(masterPassword, salt);

      // Decrypt the data
      const decryptedBuffer = await crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: iv
        },
        key,
        encrypted
      );

      // Parse and return the data
      const decoder = new TextDecoder();
      const decryptedText = decoder.decode(decryptedBuffer);
      return JSON.parse(decryptedText);

    } catch (error) {
      throw new Error('Decryption failed: Invalid password or corrupted data');
    }
  }

  /**
   * Verifies if a password can decrypt the vault
   * Returns true/false without exposing data
   */
  static async verifyPassword(masterPassword, vaultData) {
    try {
      await this.decrypt(masterPassword, vaultData);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Changes the master password
   * Decrypts with old password, re-encrypts with new password
   */
  static async changePassword(oldPassword, newPassword, oldVaultData) {
    // Decrypt with old password
    const apiKeys = await this.decrypt(oldPassword, oldVaultData);

    // Re-encrypt with new password
    return await this.encrypt(newPassword, apiKeys);
  }

  // Utility functions for buffer conversion
  static bufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  static base64ToBuffer(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  /**
   * Generates a secure random password for backup
   */
  static generateSecurePassword(length = 32) {
    const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    const randomValues = crypto.getRandomValues(new Uint8Array(length));
    return Array.from(randomValues)
      .map(x => charset[x % charset.length])
      .join('');
  }
}
