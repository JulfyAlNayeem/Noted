import { describe, it, expect } from 'vitest'
import { deriveKey, encrypt, decrypt } from './encryption'

describe('encryption utils', () => {
  it('encrypt/decrypt roundtrip using derived key', async () => {
    const password = 'test-password-123'
    const { key } = await deriveKey(password)

    const plaintext = 'Hello, world!'
    const { ciphertext, iv } = await encrypt(plaintext, key)

    const decrypted = await decrypt(ciphertext, iv, key)
    expect(decrypted).toBe(plaintext)
  })

  it('generates unique IVs for multiple encryptions', async () => {
    const password = 'another-password'
    const { key } = await deriveKey(password)

    const a = await encrypt('one', key)
    const b = await encrypt('two', key)

    // IVs should differ
    expect(a.iv).not.toBe(b.iv)

    // And both should successfully decrypt back
    expect(await decrypt(a.ciphertext, a.iv, key)).toBe('one')
    expect(await decrypt(b.ciphertext, b.iv, key)).toBe('two')
  })
})