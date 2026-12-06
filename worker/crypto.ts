export const PBKDF2_ITERATIONS = 100_000
export const SALT_BYTES = 16
export const DERIVED_KEY_BYTES = 32
export const SESSION_TOKEN_BYTES = 32

// 32 unambiguous characters (power of 2 => zero modulo bias with b & 31)
export const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

// Valid-format dummy hash used to preserve timing parity when login username does not exist
export const DUMMY_PASSWORD_HASH = `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${'0'.repeat(SALT_BYTES * 2)}$${'0'.repeat(DERIVED_KEY_BYTES * 2)}`

const textEncoder = new TextEncoder()

export function bytesToHex(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0')
  }
  return out
}

export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null
  }
  const byteLength = hex.length / 2
  const out = new Uint8Array(new ArrayBuffer(byteLength))
  for (let i = 0; i < byteLength; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(length))
  crypto.getRandomValues(out)
  return out
}

export function generateRandomHex(byteLength: number): string {
  return bytesToHex(randomBytes(byteLength))
}

export function generateSessionToken(): string {
  return generateRandomHex(SESSION_TOKEN_BYTES)
}

export function generateInviteCode(length = 8): string {
  const bytes = randomBytes(length)
  let code = ''
  for (let i = 0; i < bytes.length; i++) {
    code += INVITE_ALPHABET[bytes[i] & 31]
  }
  return code
}

export async function sha256Bytes(input: string): Promise<Uint8Array<ArrayBuffer>> {
  const encoded = textEncoder.encode(input)
  const buffer = new Uint8Array(new ArrayBuffer(encoded.byteLength))
  buffer.set(encoded)
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return new Uint8Array(digest)
}

export async function sha256Hex(input: string): Promise<string> {
  return bytesToHex(await sha256Bytes(input))
}

export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false
  }
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i]
  }
  return diff === 0
}

export async function timingSafeEqualStrings(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256Bytes(a), sha256Bytes(b)])
  return timingSafeEqualBytes(hashA, hashB)
}

async function derivePbkdf2Bits(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  bitLength: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const encoded = textEncoder.encode(password)
  const keyMaterial = new Uint8Array(new ArrayBuffer(encoded.byteLength))
  keyMaterial.set(encoded)

  const baseKey = await crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  )

  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations,
    },
    baseKey,
    bitLength,
  )

  return new Uint8Array(derived)
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const derived = await derivePbkdf2Bits(
    password,
    salt,
    PBKDF2_ITERATIONS,
    DERIVED_KEY_BYTES * 8,
  )
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(derived)}`
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false
  }

  const parts = storedHash.split('$')
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    return false
  }

  if (!/^\d+$/.test(parts[1])) {
    return false
  }

  const iterations = Number(parts[1])
  if (
    !Number.isInteger(iterations) ||
    iterations < 1 ||
    iterations > PBKDF2_ITERATIONS
  ) {
    return false
  }

  const salt = hexToBytes(parts[2])
  const expected = hexToBytes(parts[3])
  if (!salt || !expected || salt.length !== SALT_BYTES || expected.length !== DERIVED_KEY_BYTES) {
    return false
  }

  try {
    const derived = await derivePbkdf2Bits(
      password,
      salt,
      iterations,
      expected.length * 8,
    )
    return timingSafeEqualBytes(derived, expected)
  } catch {
    return false
  }
}
