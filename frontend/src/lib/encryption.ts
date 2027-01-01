import * as Crypto from 'expo-crypto';
import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToUtf8, utf8ToBytes } from '@noble/hashes/utils';

const KEY_ITERATIONS = 100_000;
const KEY_LENGTH = 32;

export type EncryptionKey = Crypto.AESEncryptionKey;

export async function deriveKey(
  password: string,
  salt?: Uint8Array,
): Promise<{ key: EncryptionKey; salt: Uint8Array }> {
  const keySalt = salt ?? (await Crypto.getRandomBytesAsync(16));
  const keyBytes = await pbkdf2Async(sha256, password, keySalt, {
    c: KEY_ITERATIONS,
    dkLen: KEY_LENGTH,
  });

  return {
    key: await Crypto.AESEncryptionKey.import(keyBytes),
    salt: keySalt,
  };
}

export async function encrypt(
  plaintext: string,
  key: EncryptionKey,
): Promise<{ ciphertext: string; iv: string }> {
  const sealed = await Crypto.aesEncryptAsync(utf8ToBytes(plaintext), key);
  const ciphertext = await sealed.ciphertext({ encoding: 'base64', includeTag: true });
  const iv = await sealed.iv('base64');
  return { ciphertext, iv };
}

export async function decrypt(
  ciphertext: string,
  iv: string,
  key: EncryptionKey,
): Promise<string> {
  const sealed = Crypto.AESSealedData.fromParts(iv, ciphertext, 16);
  const plaintext = await Crypto.aesDecryptAsync(sealed, key);
  return bytesToUtf8(plaintext);
}

export async function verifyDecryption(
  ciphertext: string,
  iv: string,
  key: EncryptionKey,
): Promise<boolean> {
  try {
    await decrypt(ciphertext, iv, key);
    return true;
  } catch {
    return false;
  }
}

export async function generateShareKey(): Promise<string> {
  const key = await Crypto.getRandomBytesAsync(32);
  return bytesToBase64(key);
}

export async function hashKey(key: string): Promise<string> {
  return bytesToBase64(sha256(utf8ToBytes(key)));
}

export async function importShareKey(base64Key: string): Promise<EncryptionKey> {
  return Crypto.AESEncryptionKey.import(base64Key, 'base64');
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
}

export function base64ToBytes(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
