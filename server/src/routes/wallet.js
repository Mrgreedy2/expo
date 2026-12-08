import express from 'express';

import { db, query, withTransaction } from '../db.js';
import { requireUser } from '../lib/auth.js';
import { receiptPdf, receiptPng, statementPdf, toCsv } from '../lib/documents.js';
import { HttpError, asyncHandler } from '../lib/http.js';
import {
  feeFor,
  formatMinor,
  fxQuote,
  fxRate,
  lockWallet,
  notify,
  placeHold,
  reference,
  toMinor,
  walletSnapshot,
} from '../lib/ledger.js';

export const walletRouter = express.Router();

const PENDING_STATUSES = ['pending', 'processing'];

function transactionView(row) {
  return {
    id: row.id,
    reference: row.reference,
    type: row.type,
    direction: row.direction,
    status: row.status,
    amountMinor: Number(row.amount_minor),
    feeMinor: Number(row.fee_minor),
    totalMinor: Number(row.total_minor),
    currency: row.currency,
    method: row.method,
    destination: row.destination,
    recipient: row.recipient,
    fx: row.fx,
    note: row.note,
    sandbox: row.sandbox,
    failureReason: row.failure_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function walletView(walletId) {
  const snapshot = await walletSnapshot(db, walletId);
  const rate = await fxRate(db);
  const pending = await query(
    `SELECT COUNT(*)::int AS count, COALESCE(SUM(total_minor), 0)::bigint AS total
     FROM transactions WHERE user_id = (SELECT user_id FROM wallets WHERE id = $1)
       AND status = ANY($2::text[])`,
    [walletId, PENDING_STATUSES]
  );
  const aedMinor = Math.round((snapshot.available / 100) * rate.rate * 100);

  return {
    currency: 'GBP',
    balanceMinor: snapshot.balance,
    reservedMinor: snapshot.reserved,
    availableMinor: snapshot.available,
    frozen: snapshot.frozen,
    pending: { count: pending.rows[0].count, totalMinor: Number(pending.rows[0].total) },
    aed: {
      amountMinor: aedMinor,
      rate: rate.rate,
      base: rate.base,
      quote: rate.quote,
      updatedAt: rate.updatedAt,
    },
  };
}

walletRouter.get(
  '/wallet',
  requireUser,
  asyncHandler(async (req, res) => {
    res.json(await walletView(req.user.wallet_id));
  })
);

walletRouter.get(
  '/transactions',
  requireUser,
  asyncHandler(async (req, res) => {
    const conditions = ['user_id = $1'];
    const params = [req.user.id];
    if (req.query.type) {
      params.push(req.query.type);
      conditions.push(`type = $${params.length}`);
    }
    if (req.query.status) {
      params.push(req.query.status);
      conditions.push(`status = $${params.length}`);
    }
    if (req.query.from) {
      params.push(req.query.from);
      conditions.push(`created_at >= $${params.length}`);
    }
    if (req.query.to) {
      params.push(req.query.to);
      conditions.push(`created_at <= ($${params.length}::date + interval '1 day')`);
    }
    const limit = Math.min(Number(req.query.limit ?? 50) || 50, 200);
    params.push(limit);
    const { rows } = await query(
      `SELECT * FROM transactions WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT $${params.length}`,
      params
    );
    res.json({ transactions: rows.map(transactionView) });
  })
);

walletRouter.get(
  '/transactions/:id',
  requireUser,
  asyncHandler(async (req, res) => {
    const { rows } = await query('SELECT * FROM transactions WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.user.id,
    ]);
    if (!rows[0]) {
      throw new HttpError(404, 'Transaction not found.');
    }
    res.json({ transaction: transactionView(rows[0]) });
  })
);

async function receiptTransaction(req) {
  const { rows } = await query('SELECT * FROM transactions WHERE id = $1 AND user_id = $2', [
    req.params.id,
    req.user.id,
  ]);
  if (!rows[0]) {
    throw new HttpError(404, 'Transaction not found.');
  }
  return rows[0];
}

walletRouter.get(
  '/transactions/:id/receipt.png',
  requireUser,
  asyncHandler(async (req, res) => {
    const transaction = await receiptTransaction(req);
    const png = await receiptPng(transaction, req.user);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="revolt-receipt-${transaction.reference}.png"`);
    res.send(png);
  })
);

walletRouter.get(
  '/transactions/:id/receipt.pdf',
  requireUser,
  asyncHandler(async (req, res) => {
    const transaction = await receiptTransaction(req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="revolt-receipt-${transaction.reference}.pdf"`);
    res.send(receiptPdf(transaction, req.user));
  })
);

walletRouter.get(
  '/statements',
  requireUser,
  asyncHandler(async (req, res) => {
    const from = String(req.query.from ?? '');
    const to = String(req.query.to ?? '');
    const { rows } = await query(
      `SELECT * FROM transactions
       WHERE user_id = $1 AND created_at >= $2::date AND created_at <= ($3::date + interval '1 day')
       ORDER BY created_at DESC`,
      [req.user.id, from || '1970-01-01', to || new Date().toISOString().slice(0, 10)]
    );

    if (req.query.format === 'csv') {
      const csv = toCsv(rows, [
        { label: 'Reference', value: (row) => row.reference },
        { label: 'Date', value: (row) => new Date(row.created_at).toISOString() },
        { label: 'Type', value: (row) => row.type },
        { label: 'Status', value: (row) => row.status },
        { label: 'Amount (GBP)', value: (row) => formatMinor(row.amount_minor) },
        { label: 'Fee (GBP)', value: (row) => formatMinor(row.fee_minor) },
        { label: 'Total (GBP)', value: (row) => formatMinor(row.total_minor) },
        { label: 'Environment', value: (row) => (row.sandbox ? 'Sandbox' : 'Live') },
      ]);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="revolt-statement.csv"');
      return res.send(csv);
    }

    if (req.query.format === 'pdf') {
      const pdf = statementPdf(rows, req.user, {
        from: from || 'account opening',
        to: to || new Date().toISOString().slice(0, 10),
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="revolt-statement.pdf"');
      return res.send(pdf);
    }

    return res.json({ transactions: rows.map(transactionView) });
  })
);

async function findByIdempotency(userId, key) {
  if (!key) {
    return null;
  }
  const { rows } = await query('SELECT * FROM transactions WHERE user_id = $1 AND idempotency_key = $2', [
    userId,
    key,
  ]);
  return rows[0] ?? null;
}

walletRouter.post(
  '/wallet/topup',
  requireUser,
  asyncHandler(async (req, res) => {
    const amountMinor = toMinor(req.body.amount);
    if (amountMinor <= 0) {
      throw new HttpError(400, 'Enter an amount greater than zero.');
    }
    const method = req.body.method === 'card' ? 'card' : 'bank_transfer';

    const existing = await findByIdempotency(req.user.id, req.body.idempotencyKey);
    if (existing) {
      return res.status(200).json({ transaction: transactionView(existing), duplicate: true });
    }

    const row = await withTransaction(async (client) => {
      const wallet = await lockWallet(client, req.user.wallet_id);
      if (wallet.frozen) {
        throw new HttpError(403, 'Your wallet is frozen. Contact support.');
      }
      const inserted = await client.query(
        `INSERT INTO transactions (reference, user_id, type, direction, status, amount_minor, fee_minor, total_minor, method, destination, recipient, idempotency_key)
         VALUES ($1, $2, 'topup', 'in', 'pending', $3, 0, $3, $4, 'wallet', '{"label":"Wallet top-up"}', $5)
         RETURNING *`,
        [reference(), req.user.id, amountMinor, method, req.body.idempotencyKey ?? null]
      );
      await notify(client, req.user.id, 'Top-up request received', `Your top-up of GBP ${formatMinor(amountMinor)} is waiting for owner approval.`);
      return inserted.rows[0];
    });

    return res.status(201).json({ transaction: transactionView(row) });
  })
);

walletRouter.post(
  '/wallet/withdraw',
  requireUser,
  asyncHandler(async (req, res) => {
    const amountMinor = toMinor(req.body.amount);
    if (amountMinor <= 0) {
      throw new HttpError(400, 'Enter an amount greater than zero.');
    }

    const existing = await findByIdempotency(req.user.id, req.body.idempotencyKey);
    if (existing) {
      return res.status(200).json({ transaction: transactionView(existing), duplicate: true });
    }

    const row = await withTransaction(async (client) => {
      const wallet = await lockWallet(client, req.user.wallet_id);
      if (wallet.frozen) {
        throw new HttpError(403, 'Your wallet is frozen. Contact support.');
      }
      const fee = await feeFor(client, { type: 'withdrawal', method: 'bank_transfer', amountMinor });
      const total = amountMinor + fee;
      const snapshot = await walletSnapshot(client, req.user.wallet_id);
      if (snapshot.available < total) {
        throw new HttpError(402, 'Not enough available balance for this withdrawal.');
      }
      const inserted = await client.query(
        `INSERT INTO transactions (reference, user_id, type, direction, status, amount_minor, fee_minor, total_minor, method, destination, recipient, idempotency_key)
         VALUES ($1, $2, 'withdrawal', 'out', 'pending', $3, $4, $5, 'bank_transfer', 'bank', '{"label":"Bank withdrawal"}', $6)
         RETURNING *`,
        [reference(), req.user.id, amountMinor, fee, total, req.body.idempotencyKey ?? null]
      );
      await placeHold(client, {
        walletId: req.user.wallet_id,
        transactionId: inserted.rows[0].id,
        amountMinor: total,
      });
      await notify(client, req.user.id, 'Withdrawal requested', `GBP ${formatMinor(total)} is reserved while the owner reviews your withdrawal.`);
      return inserted.rows[0];
    });

    return res.status(201).json({ transaction: transactionView(row) });
  })
);

walletRouter.get(
  '/notifications',
  requireUser,
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30',
      [req.user.id]
    );
    res.json({ notifications: rows });
  })
);

walletRouter.post(
  '/notifications/read',
  requireUser,
  asyncHandler(async (req, res) => {
    await query('UPDATE notifications SET read = true WHERE user_id = $1', [req.user.id]);
    res.json({ message: 'Notifications marked as read.' });
  })
);
