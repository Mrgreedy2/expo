import crypto from 'node:crypto';

import { HttpError } from './http.js';

export function toMinor(value) {
  const text = String(value ?? '').trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    throw new HttpError(400, 'Enter an amount with up to 2 decimals.');
  }
  const [whole, cents = ''] = text.split('.');
  return Number(whole) * 100 + Number(`${cents}00`.slice(0, 2));
}

export function formatMinor(minor) {
  const value = Math.abs(Number(minor));
  const whole = Math.floor(value / 100).toLocaleString('en-GB');
  return `${whole}.${String(value % 100).padStart(2, '0')}`;
}

export function reference() {
  const stamp = Date.now().toString(36).toUpperCase();
  const tail = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `RV-${stamp}-${tail}`;
}

export async function lockWallet(client, walletId) {
  const { rows } = await client.query('SELECT id, user_id, frozen FROM wallets WHERE id = $1 FOR UPDATE', [
    walletId,
  ]);
  if (!rows[0]) {
    throw new HttpError(404, 'Wallet not found.');
  }
  return rows[0];
}

export async function walletSnapshot(client, walletId) {
  const { rows } = await client.query(
    `SELECT w.id, w.frozen,
       COALESCE((SELECT SUM(amount_minor) FROM ledger_entries WHERE wallet_id = w.id), 0)::bigint AS balance,
       COALESCE((SELECT SUM(amount_minor) FROM holds WHERE wallet_id = w.id AND status = 'active'), 0)::bigint AS reserved
     FROM wallets w WHERE w.id = $1`,
    [walletId]
  );
  if (!rows[0]) {
    throw new HttpError(404, 'Wallet not found.');
  }
  const balance = Number(rows[0].balance);
  const reserved = Number(rows[0].reserved);
  return { id: rows[0].id, frozen: rows[0].frozen, balance, reserved, available: balance - reserved };
}

export async function postJournal(client, { transactionId, entries, memo }) {
  const total = entries.reduce((sum, entry) => sum + entry.amountMinor, 0);
  if (total !== 0) {
    throw new HttpError(500, 'Ledger entry does not balance.');
  }
  for (const entry of entries) {
    await client.query(
      `INSERT INTO ledger_entries (transaction_id, wallet_id, system_account, amount_minor, memo)
       VALUES ($1, $2, $3, $4, $5)`,
      [transactionId ?? null, entry.walletId ?? null, entry.system ?? null, entry.amountMinor, memo ?? null]
    );
  }
}

export async function placeHold(client, { walletId, transactionId, amountMinor }) {
  await client.query(
    `INSERT INTO holds (wallet_id, transaction_id, amount_minor, status)
     VALUES ($1, $2, $3, 'active')`,
    [walletId, transactionId, amountMinor]
  );
}

export async function releaseHold(client, transactionId, status = 'released') {
  await client.query(`UPDATE holds SET status = $2 WHERE transaction_id = $1 AND status = 'active'`, [
    transactionId,
    status,
  ]);
}

export async function feeFor(client, { type, method, destination, currency = 'GBP', amountMinor }) {
  const { rows } = await client.query(
    `SELECT * FROM fee_settings
     WHERE active
       AND type = $1
       AND (method IS NULL OR method = $2)
       AND (destination IS NULL OR destination = $3)
       AND (currency IS NULL OR currency = $4)
     ORDER BY (method IS NOT NULL) DESC, (destination IS NOT NULL) DESC, (currency IS NOT NULL) DESC
     LIMIT 1`,
    [type, method ?? null, destination ?? null, currency]
  );
  const setting = rows[0];
  if (!setting) {
    return 0;
  }
  if (setting.mode === 'fixed') {
    return Number(setting.fixed_minor);
  }
  if (setting.mode === 'percentage') {
    return Math.round((amountMinor * setting.percent_bps) / 10_000);
  }
  if (setting.mode === 'combined') {
    return Number(setting.fixed_minor) + Math.round((amountMinor * setting.percent_bps) / 10_000);
  }
  return 0;
}

export async function fxRate(client) {
  const { rows } = await client.query('SELECT base, quote, rate, updated_at FROM fx_settings WHERE id = 1');
  const row = rows[0];
  if (!row) {
    throw new HttpError(503, 'Exchange rate is not configured.');
  }
  return {
    base: row.base,
    quote: row.quote,
    rate: Number(row.rate),
    updatedAt: row.updated_at,
  };
}

export function fxQuote(rate, ttlSeconds = 120) {
  return {
    base: rate.base,
    quote: rate.quote,
    rate: rate.rate,
    updatedAt: rate.updatedAt,
    expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
  };
}

export async function notify(client, userId, title, body) {
  await client.query('INSERT INTO notifications (user_id, title, body) VALUES ($1, $2, $3)', [
    userId,
    title,
    body,
  ]);
}

export async function writeAudit(client, entry) {
  await client.query(
    `INSERT INTO audit_log (actor_id, actor_email, action, target_type, target_id, reason, balance_before, balance_after, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      entry.actorId ?? null,
      entry.actorEmail ?? null,
      entry.action,
      entry.targetType ?? null,
      entry.targetId ?? null,
      entry.reason ?? null,
      entry.balanceBefore ?? null,
      entry.balanceAfter ?? null,
      entry.metadata ?? {},
    ]
  );
}
