// Client-side encryption utilities using Web Crypto API
// All encryption/decryption happens on the client - server never sees plaintext

const ALGORITHM = 'AES-GCM'
const KEY_LENGTH = 256
const IV_LENGTH = 12 // 96 bits for GCM

// Derive a cryptographic key from user's password/key phrase
export async function deriveKey(password: string, salt?: Uint8Array): Promise<{ key: CryptoKey; salt: Uint8Array }> {
  const encoder = new TextEncoder()
  const passwordBuffer = encoder.encode(password)
  
  // Generate or use provided salt
  const keySalt = salt || crypto.getRandomValues(new Uint8Array(16))
  
  // Import password as key material (use ArrayBuffer)
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passwordBuffer.buffer as ArrayBuffer,
    'PBKDF2',
    false,
    ['deriveKey']
  )
  
  // Derive the actual encryption key (salt must be a BufferSource)
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: keySalt.buffer as ArrayBuffer,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: ALGORITHM, length: KEY_LENGTH },
    true, // Make key extractable so it can be exported to localStorage
    ['encrypt', 'decrypt']
  )
  
  return { key, salt: keySalt }
}

// Encrypt plaintext content
export async function encrypt(plaintext: string, key: CryptoKey): Promise<{ ciphertext: string; iv: string }> {
  const encoder = new TextEncoder()
  const data = encoder.encode(plaintext)
  
  // Generate random IV
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH))
  
  // Encrypt (iv must be a BufferSource) — pass ArrayBuffer for data
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: ALGORITHM, iv: iv.buffer as ArrayBuffer },
    key,
    data.buffer as ArrayBuffer
  )
  
  // Convert to base64 for storage
  const ciphertext = bufferToBase64(encryptedBuffer)
  const ivString = bufferToBase64(iv)
  
  return { ciphertext, iv: ivString }
}

// Decrypt ciphertext content
export async function decrypt(ciphertext: string, iv: string, key: CryptoKey): Promise<string> {
  const decoder = new TextDecoder()
  
  // Convert from base64
  const encryptedBuffer = base64ToBuffer(ciphertext)
  const ivBuffer = base64ToBuffer(iv)
  
  // Decrypt (iv must be a BufferSource) — pass ArrayBuffer for encrypted data
  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: ALGORITHM, iv: ivBuffer.buffer as ArrayBuffer },
    key,
    encryptedBuffer.buffer as ArrayBuffer
  )
  
  return decoder.decode(decryptedBuffer)
}

// Hash a key for verification (used for share key verification)
export async function hashKey(key: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(key)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return bufferToBase64(hashBuffer)
}

// Generate a random share key
export function generateShareKey(): string {
  const array = crypto.getRandomValues(new Uint8Array(32))
  return bufferToBase64(array)
}

// Helper: Buffer to Base64
function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

// Helper: Base64 to Buffer
function base64ToBuffer(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

// Validate that a key can decrypt content (for verification)
export async function verifyDecryption(ciphertext: string, iv: string, key: CryptoKey): Promise<boolean> {
  try {
    await decrypt(ciphertext, iv, key)
    return true
  } catch {
    return false
  }
}

// Import a raw base64 share key as CryptoKey
export async function importShareKey(base64Key: string): Promise<CryptoKey> {
  const keyData = base64ToBuffer(base64Key)
  // Ensure we pass an ArrayBuffer (slice handles byteOffset/length correctly)
  const keyArrayBuffer = keyData.buffer.slice(keyData.byteOffset, keyData.byteOffset + keyData.byteLength) as ArrayBuffer
  return await crypto.subtle.importKey(
    'raw',
    keyArrayBuffer,
    { name: ALGORITHM },
    false,
    ['encrypt', 'decrypt']
  )
}
