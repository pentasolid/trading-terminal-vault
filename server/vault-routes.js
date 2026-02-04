/**
 * Vault API Routes
 *
 * IMPORTANT: This server only stores ENCRYPTED vault blobs.
 * It cannot decrypt them without the user's master password.
 */

import express from 'express';
import crypto from 'crypto';

const router = express.Router();

// In-memory storage for POC (use database in production)
const vaultStore = new Map();
const auditLog = [];

/**
 * Simple auth middleware for POC
 * In production, use JWT or session-based auth
 */
function requireAuth(req, res, next) {
  const userId = req.headers['x-user-id'];
  if (!userId) {
    return res.status(401).json({
      error: { message: 'User ID required', code: 'UNAUTHORIZED' }
    });
  }
  req.userId = userId;
  next();
}

/**
 * Audit logging
 */
function logAuditEvent(userId, action, details = {}) {
  auditLog.push({
    timestamp: Date.now(),
    userId,
    action,
    details,
    ipAddress: details.ipAddress || 'unknown'
  });

  // Keep last 1000 events
  if (auditLog.length > 1000) {
    auditLog.shift();
  }
}

/**
 * Store encrypted vault
 * POST /api/vault/store
 */
router.post('/store', requireAuth, (req, res) => {
  try {
    const { encrypted, salt, iv, version } = req.body;
    const userId = req.userId;

    // Validate input
    if (!encrypted || !salt || !iv) {
      return res.status(400).json({
        error: { message: 'Missing required fields', code: 'INVALID_INPUT' }
      });
    }

    // Store encrypted vault (server cannot decrypt this)
    const vaultRecord = {
      userId,
      encrypted,
      salt,
      iv,
      version: version || 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      id: crypto.randomUUID()
    };

    vaultStore.set(userId, vaultRecord);

    // Audit log
    logAuditEvent(userId, 'VAULT_STORED', {
      vaultId: vaultRecord.id,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      vaultId: vaultRecord.id,
      message: 'Vault stored successfully'
    });

  } catch (error) {
    console.error('Store vault error:', error);
    res.status(500).json({
      error: { message: 'Failed to store vault', code: 'STORE_ERROR' }
    });
  }
});

/**
 * Retrieve encrypted vault
 * GET /api/vault/retrieve
 */
router.get('/retrieve', requireAuth, (req, res) => {
  try {
    const userId = req.userId;
    const vault = vaultStore.get(userId);

    if (!vault) {
      return res.status(404).json({
        error: { message: 'Vault not found', code: 'NOT_FOUND' }
      });
    }

    // Audit log
    logAuditEvent(userId, 'VAULT_RETRIEVED', {
      vaultId: vault.id,
      ipAddress: req.ip
    });

    // Return encrypted vault (server doesn't know the contents)
    res.json({
      encrypted: vault.encrypted,
      salt: vault.salt,
      iv: vault.iv,
      version: vault.version,
      createdAt: vault.createdAt,
      updatedAt: vault.updatedAt
    });

  } catch (error) {
    console.error('Retrieve vault error:', error);
    res.status(500).json({
      error: { message: 'Failed to retrieve vault', code: 'RETRIEVE_ERROR' }
    });
  }
});

/**
 * Delete vault
 * DELETE /api/vault/delete
 */
router.delete('/delete', requireAuth, (req, res) => {
  try {
    const userId = req.userId;
    const vault = vaultStore.get(userId);

    if (!vault) {
      return res.status(404).json({
        error: { message: 'Vault not found', code: 'NOT_FOUND' }
      });
    }

    // Delete vault
    vaultStore.delete(userId);

    // Audit log
    logAuditEvent(userId, 'VAULT_DELETED', {
      vaultId: vault.id,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Vault deleted successfully'
    });

  } catch (error) {
    console.error('Delete vault error:', error);
    res.status(500).json({
      error: { message: 'Failed to delete vault', code: 'DELETE_ERROR' }
    });
  }
});

/**
 * Check if vault exists
 * GET /api/vault/exists
 */
router.get('/exists', requireAuth, (req, res) => {
  try {
    const userId = req.userId;
    const exists = vaultStore.has(userId);

    res.json({
      exists,
      userId
    });

  } catch (error) {
    console.error('Check vault error:', error);
    res.status(500).json({
      error: { message: 'Failed to check vault', code: 'CHECK_ERROR' }
    });
  }
});

/**
 * Get audit log (admin only)
 * GET /api/vault/audit
 */
router.get('/audit', requireAuth, (req, res) => {
  try {
    const userId = req.userId;

    // In production, check admin permissions

    // Filter logs for this user
    const userLogs = auditLog.filter(log => log.userId === userId);

    res.json({
      logs: userLogs,
      total: userLogs.length
    });

  } catch (error) {
    console.error('Audit log error:', error);
    res.status(500).json({
      error: { message: 'Failed to retrieve audit log', code: 'AUDIT_ERROR' }
    });
  }
});

/**
 * Health check for vault service
 * GET /api/vault/health
 */
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    vaultsStored: vaultStore.size,
    auditLogSize: auditLog.length,
    timestamp: Date.now()
  });
});

export { router as vaultRoutes };
