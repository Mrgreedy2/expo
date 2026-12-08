import express from 'express';

import { db, query, withTransaction } from '../db.js';
import {
  clearSessionCookie,
  createSession,
  generateTotpSecret,
  hashPassword,
  normalizeEmail,
  otpauthUrl,
  randomToken,
  requireOwner,
  requireUser,
  sessionCookie,
  sha256,
  userForToken,
  verifyPassword,
  verifyTotp,
  requestToken,
} from '../lib/auth.js';
import { HttpError, asyncHandler } from '../lib/http.js';
import { walletSnapshot } from '../lib/ledger.js';
import { isEmailDeliveryEnabled, sendMail } from '../lib/mailer.js';

export const authRouter = express.Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(user, wallet) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    emailVerified: user.email_verified,
    mfaEnabled: user.mfa_enabled,
    mobileNumber: user.mobile_number,
    landlineNumber: user.landline_number,
    homeAddress: user.home_address,
    wallet: wallet
      ? {
          id: wallet.id,
          currency: wallet.currency ?? 'GBP',
          frozen: Boolean(wallet.frozen),
          balance: Number(wallet.balance),
          reserved: Number(wallet.reserved),
          available: Number(wallet.available),
        }
      : undefined,
  };
}

async function issueToken(db, userId, kind, minutes) {
  const token = randomToken();
  await db.query(
    `INSERT INTO auth_tokens (user_id, kind, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + ($4 || ' minutes')::interval)`,
    [userId, kind, sha256(token), String(minutes)]
  );
  return token;
}

function sandboxLink(path, token) {
  const base = process.env.APP_BASE_URL ?? '';
  return `${base}${path}?token=${token}`;
}

async function deliverLink({ email, path, token, subject, intro }) {
  const url = sandboxLink(path, token);
  if (!isEmailDeliveryEnabled()) {
    console.log(`[sandbox] ${subject} for ${email}: ${url}`);
    return { sandbox: { token, url }, failed: false };
  }
  try {
    await sendMail({
      to: email,
      subject,
      text: `${intro}\n\n${url}`,
      html: `<p>${intro}</p><p><a href="${url}">${url}</a></p>`,
    });
    return { sandbox: null, failed: false };
  } catch (error) {
    console.error(`[email] ${subject} to ${email} failed: ${error.message}`);
    return { sandbox: null, failed: true };
  }
}

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password ?? '');
    const fullName = String(req.body.fullName ?? '').trim();
    const mobileNumber = String(req.body.mobileNumber ?? '').replace(/[\s-]/g, '');
    const landlineNumber = String(req.body.landlineNumber ?? '').replace(/[\s-]/g, '');
    const homeAddress = String(req.body.homeAddress ?? '').trim();

    if (!EMAIL_PATTERN.test(email)) {
      throw new HttpError(400, 'Enter a valid email address.');
    }
    if (password.length < 8) {
      throw new HttpError(400, 'Password must be at least 8 characters.');
    }
    if (fullName.length < 2) {
      throw new HttpError(400, 'Enter your full name.');
    }
    if (!/^\+?\d{7,15}$/.test(mobileNumber)) {
      throw new HttpError(400, 'Enter a valid mobile number.');
    }
    if (landlineNumber && !/^\+?\d{7,15}$/.test(landlineNumber)) {
      throw new HttpError(400, 'Enter a valid landline number, or leave it empty.');
    }
    if (homeAddress.length < 6) {
      throw new HttpError(400, 'Enter your home address.');
    }

    const result = await withTransaction(async (client) => {
      const existing = await client.query('SELECT id FROM users WHERE email = $1', [email]);
      if (existing.rows[0]) {
        throw new HttpError(409, 'An account with this email already exists.');
      }
      const inserted = await client.query(
        `INSERT INTO users (email, password_hash, full_name, role, mobile_number, landline_number, home_address)
         VALUES ($1, $2, $3, 'customer', $4, $5, $6) RETURNING *`,
        [email, hashPassword(password), fullName, mobileNumber, landlineNumber || null, homeAddress]
      );
      const user = inserted.rows[0];
      await client.query('INSERT INTO wallets (user_id) VALUES ($1)', [user.id]);
      const token = await issueToken(client, user.id, 'verify', 60 * 24);
      return { user, token };
    });

    const delivery = await deliverLink({
      email,
      path: '/verify',
      token: result.token,
      subject: 'Verify your Revolt Bank Wallet email',
      intro: 'Confirm this email address to start using your Revolt Bank Wallet.',
    });

    res.status(201).json({
      message: delivery.failed
        ? 'Account created, but we could not send the verification email. Use resend verification to try again.'
        : delivery.sandbox
          ? 'Account created. Verify your email to start using the wallet.'
          : 'Account created. We sent a verification link to your email.',
      ...(delivery.sandbox ? { sandboxVerification: delivery.sandbox } : {}),
    });
  })
);

authRouter.post(
  '/verify-email',
  asyncHandler(async (req, res) => {
    const token = String(req.body.token ?? '').trim();
    const { rows } = await query(
      `SELECT * FROM auth_tokens WHERE token_hash = $1 AND kind = 'verify' AND used_at IS NULL AND expires_at > now()`,
      [sha256(token)]
    );
    if (!rows[0]) {
      throw new HttpError(400, 'This verification link is invalid or has expired.');
    }
    await withTransaction(async (client) => {
      await client.query('UPDATE users SET email_verified = true WHERE id = $1', [rows[0].user_id]);
      await client.query('UPDATE auth_tokens SET used_at = now() WHERE id = $1', [rows[0].id]);
    });
    res.json({ message: 'Email verified. You can sign in now.' });
  })
);

authRouter.post(
  '/resend-verification',
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const { rows } = await query('SELECT id, email_verified FROM users WHERE email = $1', [email]);
    if (!rows[0] || rows[0].email_verified) {
      return res.json({ message: 'If the account needs verification, a new link has been created.' });
    }
    const token = await issueToken(db, rows[0].id, 'verify', 60 * 24);
    const delivery = await deliverLink({
      email,
      path: '/verify',
      token,
      subject: 'Verify your Revolt Bank Wallet email',
      intro: 'Confirm this email address to start using your Revolt Bank Wallet.',
    });
    return res.json({
      message: delivery.failed
        ? 'We could not send the verification email. Try again in a moment.'
        : delivery.sandbox
          ? 'Verification link created.'
          : 'We sent a new verification link to your email.',
      ...(delivery.sandbox ? { sandboxVerification: delivery.sandbox } : {}),
    });
  })
);

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password ?? '');
    const { rows } = await query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];

    if (!user || !verifyPassword(password, user.password_hash)) {
      throw new HttpError(401, 'Email or password is incorrect.');
    }
    if (!user.email_verified) {
      throw new HttpError(403, 'Verify your email before signing in.');
    }

    if (user.role === 'owner') {
      if (!user.mfa_enabled) {
        throw new HttpError(403, 'Owner MFA is not configured yet.');
      }
      const challengeToken = await issueToken(db, user.id, 'mfa', 10);
      return res.json({ mfaRequired: true, challengeToken });
    }

    const token = await createSession(db, user.id);
    const wallet = await walletSnapshot(db, user.wallet_id ?? (await walletIdFor(user.id)));
    res.setHeader('Set-Cookie', sessionCookie(token));
    return res.json({ user: publicUser(user, wallet), token });
  })
);

async function walletIdFor(userId) {
  const { rows } = await query('SELECT id FROM wallets WHERE user_id = $1', [userId]);
  return rows[0]?.id;
}

authRouter.post(
  '/login/mfa',
  asyncHandler(async (req, res) => {
    const challenge = String(req.body.challengeToken ?? '');
    const code = String(req.body.code ?? '');
    const { rows } = await query(
      `SELECT t.id AS token_id, t.user_id, t.used_at, u.* FROM auth_tokens t JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = $1 AND t.kind = 'mfa' AND t.used_at IS NULL AND t.expires_at > now()`,
      [sha256(challenge)]
    );
    const user = rows[0];
    if (!user) {
      throw new HttpError(401, 'This sign-in session expired. Start again.');
    }
    if (!verifyTotp(user.mfa_secret, code)) {
      throw new HttpError(401, 'That authentication code is not valid.');
    }
    await query('UPDATE auth_tokens SET used_at = now() WHERE id = $1', [user.token_id]);
    const token = await createSession(db, user.id);
    const wallet = await walletSnapshot(db, await walletIdFor(user.id));
    res.setHeader('Set-Cookie', sessionCookie(token));
    res.json({ user: publicUser(user, wallet), token });
  })
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = requestToken(req);
    if (token) {
      await query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
    }
    res.setHeader('Set-Cookie', clearSessionCookie());
    res.json({ message: 'Signed out.' });
  })
);

authRouter.get(
  '/me',
  asyncHandler(async (req, res) => {
    const user = await userForToken(query, requestToken(req));
    if (!user) {
      throw new HttpError(401, 'Sign in to continue.');
    }
    const wallet = await walletSnapshot(db, user.wallet_id);
    res.json({ user: publicUser(user, wallet) });
  })
);

authRouter.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const { rows } = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (!rows[0]) {
      return res.json({ message: 'If the account exists, a reset link has been created.' });
    }
    const token = await issueToken(db, rows[0].id, 'reset', 60);
    const delivery = await deliverLink({
      email,
      path: '/reset',
      token,
      subject: 'Reset your Revolt Bank Wallet password',
      intro:
        'Use this link to set a new password for your Revolt Bank Wallet account. It expires in one hour.',
    });
    return res.json({
      message: delivery.failed
        ? 'We could not send the reset email. Try again in a moment.'
        : delivery.sandbox
          ? 'Password reset link created.'
          : 'If the account exists, we sent a password reset link to that email.',
      ...(delivery.sandbox ? { sandboxReset: delivery.sandbox } : {}),
    });
  })
);

authRouter.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const token = String(req.body.token ?? '').trim();
    const password = String(req.body.password ?? '');
    if (password.length < 8) {
      throw new HttpError(400, 'Password must be at least 8 characters.');
    }
    const { rows } = await query(
      `SELECT * FROM auth_tokens WHERE token_hash = $1 AND kind = 'reset' AND used_at IS NULL AND expires_at > now()`,
      [sha256(token)]
    );
    if (!rows[0]) {
      throw new HttpError(400, 'This reset link is invalid or has expired.');
    }
    await withTransaction(async (client) => {
      await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
        rows[0].user_id,
        hashPassword(password),
      ]);
      await client.query('UPDATE auth_tokens SET used_at = now() WHERE id = $1', [rows[0].id]);
      await client.query('DELETE FROM sessions WHERE user_id = $1', [rows[0].user_id]);
    });
    res.json({ message: 'Password updated. Sign in with your new password.' });
  })
);

authRouter.get(
  '/mfa/status',
  requireOwner,
  asyncHandler(async (req, res) => {
    res.json({ enabled: req.user.mfa_enabled, secretConfigured: Boolean(req.user.mfa_secret) });
  })
);

authRouter.post(
  '/mfa/setup',
  asyncHandler(async (req, res) => {
    const user = await userForToken(query, requestToken(req));
    if (!user || user.role !== 'owner') {
      throw new HttpError(403, 'Owner admin access only.');
    }
    const secret = generateTotpSecret();
    await query('UPDATE users SET mfa_secret = $2, mfa_enabled = false WHERE id = $1', [user.id, secret]);
    res.json({ secret, otpauthUrl: otpauthUrl(secret, user.email) });
  })
);

authRouter.post(
  '/mfa/enable',
  asyncHandler(async (req, res) => {
    const user = await userForToken(query, requestToken(req));
    if (!user || user.role !== 'owner') {
      throw new HttpError(403, 'Owner admin access only.');
    }
    if (!verifyTotp(user.mfa_secret, req.body.code)) {
      throw new HttpError(400, 'That authentication code is not valid.');
    }
    await query('UPDATE users SET mfa_enabled = true WHERE id = $1', [user.id]);
    res.json({ message: 'MFA enabled.' });
  })
);
