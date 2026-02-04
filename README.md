# Trading Terminal Vault

**Encrypted vault for secure API key storage with client-side encryption**

This package provides a zero-knowledge encrypted vault system for storing cryptocurrency exchange API keys. All encryption and decryption happens client-side in the browser - the server only stores encrypted blobs.

## 🔐 Security Architecture

```
┌──────────────────────────────────────┐
│         Browser (Client)             │
│                                      │
│  User enters master password         │
│           ↓                          │
│  PBKDF2 key derivation              │
│  (100,000 iterations + SHA-256)     │
│           ↓                          │
│  AES-256-GCM encryption             │
│  (authenticated encryption)          │
│           ↓                          │
│  Encrypted blob created              │
│  {encrypted, salt, iv, version}      │
└──────────────────────────────────────┘
           ↓
    Encrypted blob sent
    (password never sent!)
           ↓
┌──────────────────────────────────────┐
│          Server                      │
│                                      │
│  Stores encrypted blob only          │
│  Cannot decrypt (no password)        │
│  Cannot see API keys                 │
└──────────────────────────────────────┘
```

## ✨ Key Features

### Zero-Knowledge Architecture
- ✅ Master password NEVER leaves browser
- ✅ Encryption/decryption happens client-side
- ✅ Server cannot decrypt vault
- ✅ Server cannot see API keys

### Strong Encryption
- 🔒 **AES-256-GCM** - Authenticated encryption
- 🔒 **PBKDF2** - 100,000 iterations with SHA-256
- 🔒 **Random salt** - Unique per vault
- 🔒 **Random IV** - Unique per encryption

### Session Management
- ⏱️ 30-minute session timeout
- 🔓 Auto-lock on inactivity
- 💾 Decrypted keys kept in memory only
- 🗑️ Automatic session cleanup

### Browser Storage
- 💾 **IndexedDB** - Persistent encrypted vault storage
- 🔄 **Session storage** - Temporary decrypted key storage
- 📦 **Export/Import** - Vault backup functionality

## 📦 Installation

```bash
cd trading-terminal-vault
npm install
```

## 🚀 Usage

### Start the Server

```bash
npm start
```

Server runs on `http://localhost:3000` by default.

### Development Mode

```bash
npm run dev
```

Uses nodemon for auto-restart on file changes.

## 📚 Client API Reference

### VaultManager

High-level API for vault operations.

```javascript
import { getVaultManager } from './client/vault-manager.js';

const vault = getVaultManager();
```

#### Create Vault

```javascript
await vault.createVault('user123', 'master-password', {
  binance: {
    apiKey: 'key1',
    secret: 'secret1'
  },
  coinbase: {
    apiKey: 'key2',
    secret: 'secret2',
    passphrase: 'pass2'
  }
});
```

#### Unlock Vault

```javascript
const success = await vault.unlockVault('user123', 'master-password');
// Creates 30-minute session with decrypted keys
```

#### Get Exchange Keys

```javascript
const keys = await vault.getExchangeKeys('user123', 'binance');
// { apiKey: 'key1', secret: 'secret1' }
```

#### Update Exchange Keys

```javascript
await vault.updateExchangeKeys('user123', 'kraken', {
  apiKey: 'new-key',
  secret: 'new-secret'
});
```

#### Lock Vault

```javascript
await vault.lockVault('user123');
// Destroys session, clears decrypted keys from memory
```

#### Change Master Password

```javascript
await vault.changeMasterPassword(
  'user123',
  'old-password',
  'new-password'
);
```

#### Export/Import

```javascript
// Export (encrypted)
const encryptedBlob = await vault.exportVault('user123');

// Import
await vault.importVault('user123', encryptedBlob);
```

### CryptoVault

Low-level encryption utilities using Web Crypto API.

```javascript
import { CryptoVault } from './client/crypto-vault.js';
```

#### Encrypt

```javascript
const encrypted = await CryptoVault.encrypt(
  { apiKey: 'key', secret: 'secret' },
  'master-password'
);
// Returns: { encrypted, salt, iv, version }
```

#### Decrypt

```javascript
const data = await CryptoVault.decrypt(
  encryptedBlob,
  'master-password'
);
// Returns: { apiKey: 'key', secret: 'secret' }
```

#### Verify Password

```javascript
const isValid = await CryptoVault.verifyPassword(
  encryptedBlob,
  'master-password'
);
// Returns: true/false
```

### VaultStorage

IndexedDB storage wrapper.

```javascript
import { getVaultStorage } from './client/vault-storage.js';

const storage = getVaultStorage();
```

#### Save Vault

```javascript
await storage.saveVault('user123', encryptedBlob);
```

#### Load Vault

```javascript
const vault = await storage.loadVault('user123');
```

#### Session Management

```javascript
// Create session (30-minute TTL)
await storage.createSession('user123', decryptedData);

// Get active session
const session = await storage.getSession('user123');

// Destroy session
await storage.destroySession('user123');
```

## 🌐 Server API Reference

### Vault Endpoints

All endpoints require `x-user-id` header for simple POC authentication.

#### Store Encrypted Vault

```
POST /api/vault/store
Content-Type: application/json
x-user-id: user123

{
  "vault": {
    "encrypted": "...",
    "salt": "...",
    "iv": "...",
    "version": 1
  }
}
```

#### Retrieve Encrypted Vault

```
GET /api/vault/retrieve
x-user-id: user123

Response: {
  "vault": { ... }
}
```

#### Check Vault Exists

```
GET /api/vault/exists
x-user-id: user123

Response: {
  "exists": true
}
```

#### Delete Vault

```
DELETE /api/vault/delete
x-user-id: user123

Response: {
  "success": true
}
```

#### Audit Logs

```
GET /api/vault/audit
x-user-id: user123

Response: {
  "logs": [
    {
      "action": "store",
      "timestamp": 1234567890,
      "userId": "user123"
    }
  ]
}
```

#### Health Check

```
GET /api/vault/health

Response: {
  "status": "healthy",
  "vaultCount": 5
}
```

## 🔒 Security Details

### Encryption Algorithm

**AES-256-GCM (Galois/Counter Mode)**
- 256-bit key size
- Authenticated encryption (AEAD)
- Protects against tampering
- Detects unauthorized modifications

### Key Derivation

**PBKDF2 (Password-Based Key Derivation Function 2)**
- 100,000 iterations
- SHA-256 hash function
- 16-byte random salt
- Produces 256-bit encryption key

### Random Generation

- **Salt**: 16 bytes (128 bits) - Crypto.getRandomValues()
- **IV**: 12 bytes (96 bits) - Crypto.getRandomValues()
- Unique per encryption operation
- Cryptographically secure random number generator

### Session Security

- **TTL**: 30 minutes (1800 seconds)
- **Auto-lock**: After inactivity
- **Memory-only**: Decrypted keys never written to disk
- **Cleanup**: Expired sessions automatically purged

## 📁 Project Structure

```
trading-terminal-vault/
├── client/
│   ├── crypto-vault.js          # Encryption/decryption (Web Crypto API)
│   ├── vault-storage.js         # IndexedDB wrapper
│   └── vault-manager.js         # High-level vault operations
├── server/
│   ├── server.js                # Express server
│   └── vault-routes.js          # Vault API endpoints
├── public/                      # Static files (if needed)
├── package.json
└── README.md
```

## 🔗 Dependencies

- **express** (^4.22.1) - HTTP server framework
- **cors** (^2.8.6) - Cross-origin request handling
- **helmet** (^7.2.0) - Security headers
- **express-rate-limit** (^7.1.5) - Rate limiting

## 🧪 Testing

### Create and Test Vault

```javascript
import { getVaultManager } from './client/vault-manager.js';

const vault = getVaultManager();

// Create vault
await vault.createVault('test-user', 'test-password', {
  binance: {
    apiKey: 'test-key',
    secret: 'test-secret'
  }
});

// Unlock vault
const unlocked = await vault.unlockVault('test-user', 'test-password');
console.log('Unlocked:', unlocked);

// Get keys
const keys = await vault.getExchangeKeys('test-user', 'binance');
console.log('Keys:', keys);

// Lock vault
await vault.lockVault('test-user');
```

### Test Encryption

```javascript
import { CryptoVault } from './client/crypto-vault.js';

const data = { apiKey: 'test', secret: 'secret' };
const password = 'test-password';

// Encrypt
const encrypted = await CryptoVault.encrypt(data, password);
console.log('Encrypted:', encrypted);

// Decrypt
const decrypted = await CryptoVault.decrypt(encrypted, password);
console.log('Decrypted:', decrypted);

// Verify password
const isValid = await CryptoVault.verifyPassword(encrypted, password);
console.log('Password valid:', isValid);
```

## 🚨 Security Considerations

### Production Deployment

1. **Authentication**: Replace `x-user-id` header with proper auth (JWT, OAuth)
2. **Database**: Replace in-memory storage with encrypted database
3. **HTTPS**: Always use HTTPS in production
4. **Rate Limiting**: Adjust rate limits for production traffic
5. **CORS**: Restrict origins to your domain only
6. **Monitoring**: Log all vault access attempts
7. **Backup**: Implement secure vault backup strategy

### Best Practices

1. **Master Password**:
   - Minimum 12 characters
   - Mix of upper/lower/numbers/symbols
   - Never reuse passwords
   - Use password manager

2. **API Keys**:
   - Use read-only keys when possible
   - Set IP whitelist restrictions
   - Enable withdrawal whitelist
   - Monitor for unauthorized access

3. **Session Management**:
   - Lock vault when not in use
   - Never share sessions
   - Clear browser data on public computers
   - Use private/incognito mode on shared devices

## 🐛 Known Limitations (POC)

- In-memory vault storage (use database in production)
- Simple header-based auth (use proper auth system)
- No backup/recovery mechanism
- No multi-device sync
- No 2FA support (yet)

## 📄 License

MIT

## 🔗 Related Packages

- `@trading-terminal/request-signer` - HMAC signing utilities
- `@trading-terminal/proxy-server` - Exchange API proxy
