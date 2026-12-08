import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';

const API = process.env.API_BASE_URL ?? 'http://127.0.0.1:8000';
const OWNER_EMAIL = process.env.OWNER_EMAIL ?? 'owner@revoltwallet.test';
const OWNER_PASSWORD = process.env.OWNER_PASSWORD ?? 'RevoltOwner!23';
const OWNER_MFA_SECRET = process.env.OWNER_MFA_SECRET ?? 'JBSWY3DPEHPK3PXP';
const CUSTOMER = { email: 'demo@revoltwallet.test', password: 'DemoPass123!' };

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(secret) {
  let bits = '';
  for (const character of secret.replace(/=+$/, '').toUpperCase()) {
    bits += BASE32.indexOf(character).toString(2).padStart(5, '0');
  }
  const bytes = Buffer.alloc(Math.floor(bits.length / 8));
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = parseInt(bits.slice(index * 8, index * 8 + 8), 2);
  }
  return bytes;
}

function totpCode(secret, at = Date.now()) {
  const counter = Math.floor(at / 30_000);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter >>> 0, 4);
  const digest = crypto.createHmac('sha1', base32Decode(secret)).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0xf;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, '0');
}

async function request(method, path, { body, token } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let parsed = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text };
  }
  return { status: response.status, body: parsed, setCookie: response.headers.get('set-cookie') };
}

function ownerChallenge() {
  return request('POST', '/api/auth/login', {
    body: { email: OWNER_EMAIL, password: OWNER_PASSWORD },
  });
}

async function signOut(token) {
  await request('POST', '/api/auth/logout', { token });
}

describe('owner admin login and MFA', () => {
  it('rejects a wrong password without issuing a challenge', async () => {
    const { status, body } = await request('POST', '/api/auth/login', {
      body: { email: OWNER_EMAIL, password: 'not-the-password' },
    });
    assert.equal(status, 401);
    assert.equal(body.error, 'Email or password is incorrect.');
    assert.equal(body.challengeToken, undefined);
  });

  it('returns an MFA challenge instead of a session for valid owner credentials', async () => {
    const { status, body, setCookie } = await ownerChallenge();
    assert.equal(status, 200);
    assert.equal(body.mfaRequired, true);
    assert.ok(body.challengeToken, 'expected a challenge token');
    assert.equal(body.user, undefined);
    assert.equal(body.token, undefined);
    assert.equal(setCookie, null);
  });

  it('rejects an invalid authenticator code and keeps the challenge open', async () => {
    const challenge = (await ownerChallenge()).body.challengeToken;
    const { status, body, setCookie } = await request('POST', '/api/auth/login/mfa', {
      body: { challengeToken: challenge, code: '000000' },
    });
    assert.equal(status, 401);
    assert.equal(body.error, 'That authentication code is not valid.');
    assert.equal(setCookie, null);

    const retry = await request('POST', '/api/auth/login/mfa', {
      body: { challengeToken: challenge, code: totpCode(OWNER_MFA_SECRET) },
    });
    assert.equal(retry.status, 200);
    await signOut(retry.body.token);
  });

  it('rejects malformed and unknown challenge tokens', async () => {
    const malformed = await request('POST', '/api/auth/login/mfa', {
      body: { challengeToken: 'not-a-token', code: totpCode(OWNER_MFA_SECRET) },
    });
    assert.equal(malformed.status, 401);
    assert.equal(malformed.body.error, 'This sign-in session expired. Start again.');
  });

  it('grants owner access only after a valid authenticator code', async () => {
    const challenge = (await ownerChallenge()).body.challengeToken;
    const { status, body, setCookie } = await request('POST', '/api/auth/login/mfa', {
      body: { challengeToken: challenge, code: totpCode(OWNER_MFA_SECRET) },
    });
    assert.equal(status, 200);
    assert.equal(body.user.email, OWNER_EMAIL);
    assert.equal(body.user.role, 'owner');
    assert.equal(body.user.mfaEnabled, true);
    assert.ok(body.token);
    assert.match(setCookie ?? '', /HttpOnly/);

    const anonymous = await request('GET', '/api/admin/customers');
    assert.ok([401, 403].includes(anonymous.status), `anonymous status ${anonymous.status}`);

    const authorised = await request('GET', '/api/admin/customers', { token: body.token });
    assert.equal(authorised.status, 200);
    assert.ok(Array.isArray(authorised.body.customers));

    await signOut(body.token);
    const afterSignOut = await request('GET', '/api/admin/customers', { token: body.token });
    assert.ok([401, 403].includes(afterSignOut.status), `signed-out status ${afterSignOut.status}`);
  });

  it('accepts a challenge token only once', async () => {
    const challenge = (await ownerChallenge()).body.challengeToken;
    const code = totpCode(OWNER_MFA_SECRET);
    const first = await request('POST', '/api/auth/login/mfa', { body: { challengeToken: challenge, code } });
    assert.equal(first.status, 200);

    const second = await request('POST', '/api/auth/login/mfa', { body: { challengeToken: challenge, code } });
    assert.equal(second.status, 401);
    assert.equal(second.body.error, 'This sign-in session expired. Start again.');

    await signOut(first.body.token);
  });

  it('does not offer the owner MFA challenge to a customer account', async () => {
    const { status, body } = await request('POST', '/api/auth/login', { body: CUSTOMER });
    assert.equal(status, 200);
    assert.equal(body.mfaRequired, undefined);
    assert.equal(body.user.role, 'customer');
    await signOut(body.token);
  });
});
