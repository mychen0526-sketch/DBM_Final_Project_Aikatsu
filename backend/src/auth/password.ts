import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto'

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex')
  return `pbkdf2-sha256$600000$${salt}$${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [algorithm, iterations, salt, expected] = stored.split('$')
  if (algorithm !== 'pbkdf2-sha256' || iterations !== '600000' ||
    !/^[a-f0-9]{32}$/.test(salt ?? '') || !/^[a-f0-9]{64}$/.test(expected ?? '')) return false
  const actual = pbkdf2Sync(password, salt, 600000, 32, 'sha256')
  const expectedBytes = Uint8Array.from(expected.match(/../g)!, (hex) => parseInt(hex, 16))
  return timingSafeEqual(actual, expectedBytes)
}

export async function hashToken(token: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function createToken(): string {
  return randomBytes(32).toString('hex')
}
