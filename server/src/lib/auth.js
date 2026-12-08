import crypto from 'node:crypto';

const SESSION_COOKIE = 'revolt_session';
const SESSION_DAYS = 7;

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password, stored) {
  const [scheme, salt, expected] = String(stored ?? '').split(':');
  if (scheme !== 'scrypt' || !salt || !expected) {
    return false;
  }
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  const a = Buffer.from(derived, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function parseCookies(header = '') {
  return header.split(';').reduce((cookies, part) => {
    const index = part.indexOf('=');
    if (index > 0) {
      cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
    }
    return cookies;
  }, {});
}

export function sessionCookie(token, maxAgeSeconds = SESSION_DAYS * 24 * 60 * 60) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function bearerToken(req) {
  const header = req.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

export function requestToken(req) {
  return bearerToken(req) || parseCookies(req.headers.cookie)[SESSION_COOKIE] || '';
}

export async function createSession(db, userId) {
  const token = randomToken();
  await db.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + interval '${SESSION_DAYS} days')`,
    [userId, sha256(token)]
  );
  return token;
}

export async function userForToken(db, token) {
  if (!token) {
    return null;
  }
  const { rows } = await db.query(
    `SELECT u.*, w.id AS wallet_id, w.frozen AS wallet_frozen
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN wallets w ON w.user_id = u.id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)]
  );
  return rows[0] ?? null;
}

export async function destroySession(db, token) {
  if (token) {
    await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
  }
}

export async function requireUser(req, res, next) {
  try {
    const user = await userForToken(req.db, requestToken(req));
    if (!user) {
      return res.status(401).json({ error: 'Sign in to continue.' });
    }
    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

export async function requireOwner(req, res, next) {
  try {
    const user = await userForToken(req.db, requestToken(req));
    if (!user) {
      return res.status(401).json({ error: 'Sign in to continue.' });
    }
    if (user.role !== 'owner' || !user.mfa_enabled) {
      return res.status(403).json({ error: 'Owner admin access only.' });
    }
    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input) {
  const clean = String(input).replace(/=+$/, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) {
      continue;
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

export function totpCode(secret, timestamp = Date.now(), step = 30) {
  const counter = Math.floor(timestamp / 1000 / step);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter % 2 ** 32, 4);
  const digest = crypto.createHmac('sha1', base32Decode(secret)).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotp(secret, code) {
  const candidate = String(code ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(candidate) || !secret) {
    return false;
  }
  const now = Date.now();
  return [-1, 0, 1].some((offset) => totpCode(secret, now + offset * 30_000) === candidate);
}

export function otpauthUrl(secret, email) {
  const label = encodeURIComponent(`Revolt Bank Wallet:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=Revolt%20Bank%20Wallet&algorithm=SHA1&digits=6&period=30`;
}
