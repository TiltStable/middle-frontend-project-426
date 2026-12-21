import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import type { ScryptOptions } from 'node:crypto';

// The stored format carries its own cost parameters so hashes can be
// re-costed later without a migration: scrypt:N:r:p:saltHex:hashHex.
const SCRYPT_COST: ScryptOptions = { N: 16384, r: 8, p: 1 };
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

function scryptAsync(
  password: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey);
    });
  });
}

const COST_IS_VALID = (N: number, r: number, p: number): boolean =>
  Number.isInteger(N) &&
  N >= 2 &&
  N <= 2 ** 20 &&
  (N & (N - 1)) === 0 &&
  Number.isInteger(r) &&
  r >= 1 &&
  Number.isInteger(p) &&
  p >= 1;

// Hashes come from our own database: a cost far above the working one means
// a corrupted or planted row, and scrypt memory grows linearly with N
// (128 * N * r bytes). Rejecting before the computation keeps one bad row
// from turning every login into a giant allocation that fails as a 401.
const PARANOID_MAX_COST = 2 ** 16;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derived = await scryptAsync(password, salt, KEY_LENGTH, SCRYPT_COST);
  return [
    'scrypt',
    String(SCRYPT_COST.N),
    String(SCRYPT_COST.r),
    String(SCRYPT_COST.p),
    salt.toString('hex'),
    derived.toString('hex'),
  ].join(':');
}

// Fails closed on any malformed stored hash. Buffer.from(hex) does NOT throw
// on garbage: it silently truncates, and an empty expected buffer would
// timingSafeEqual against an empty derived buffer — accepting every password.
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }

  const N = Number.parseInt(parts[1] ?? '', 10);
  const r = Number.parseInt(parts[2] ?? '', 10);
  const p = Number.parseInt(parts[3] ?? '', 10);
  if (!COST_IS_VALID(N, r, p) || N > PARANOID_MAX_COST) {
    return false;
  }

  const salt = Buffer.from(parts[4] ?? '', 'hex');
  const expected = Buffer.from(parts[5] ?? '', 'hex');
  if (salt.length !== SALT_LENGTH || expected.length !== KEY_LENGTH) {
    return false;
  }

  try {
    const derived = await scryptAsync(password, salt, expected.length, {
      N,
      r,
      p,
    });
    return timingSafeEqual(derived, expected);
  } catch (error) {
    // Auth outcomes are decided by timingSafeEqual, not by exceptions: the
    // only things reaching this handler are systemic failures (memory
    // pressure, crypto worker errors). Fail closed, but loudly, so a
    // corrupted hash is never read by operators as a run of wrong passwords.
    console.error('[auth] scrypt verification threw:', error);
    return false;
  }
}
