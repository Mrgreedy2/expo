import express from 'express';

import { db, query, withTransaction } from '../db.js';
import { requireOwner } from '../lib/auth.js';
import { buildPdf, toCsv } from '../lib/documents.js';
import { HttpError, asyncHandler } from '../lib/http.js';
import {
  formatMinor,
  lockWallet,
  notify,
  postJournal,
  reference,
  releaseHold,
  toMinor,
  walletSnapshot,
  writeAudit,
} from '../lib/ledger.js';

export const adminRouter = express.Router();

adminRouter.use(requireOwner);

adminRouter.get(
  '/customers',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT u.id, u.email, u.full_name, u.email_verified, u.created_at, u.mobile_number, u.landline_number, u.home_address,
         w.id AS wallet_id, w.frozen,
         COALESCE((SELECT SUM(amount_minor) FROM ledger_entries WHERE wallet_id = w.id), 0)::bigint AS balance,
         COALESCE((SELECT SUM(amount_minor) FROM holds WHERE wallet_id = w.id AND status = 'active'), 0)::bigint AS reserved,
         (SELECT COUNT(*)::int FROM transactions WHERE user_id = u.id) AS transaction_count
       FROM users u JOIN wallets w ON w.user_id = u.id
       WHERE u.role = 'customer'
       ORDER BY u.created_at DESC`
    );
    res.json({
      customers: rows.map((row) => ({
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        emailVerified: row.email_verified,
        createdAt: row.created_at,
        mobileNumber: row.mobile_number,
        landlineNumber: row.landline_number,
        homeAddress: row.home_address,
        walletId: row.wallet_id,
        frozen: row.frozen,
        balanceMinor: Number(row.balance),
        reservedMinor: Number(row.reserved),
        availableMinor: Number(row.balance) - Number(row.reserved),
        transactionCount: row.transaction_count,
      })),
    });
  })
);

adminRouter.get(
  '/customers/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT u.*, w.id AS wallet_id, w.frozen FROM users u JOIN wallets w ON w.user_id = u.id WHERE u.id = $1`,
      [req.params.id]
    );
    const user = rows[0];
    if (!user) {
      throw new HttpError(404, 'Customer not found.');
    }
    const snapshot = await walletSnapshot(db, user.wallet_id);
    const transactions = await query(
      'SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
      [user.id]
    );
    const cards = await query('SELECT * FROM cards WHERE user_id = $1', [user.id]);
    res.json({
      customer: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        emailVerified: user.email_verified,
        createdAt: user.created_at,
        mobileNumber: user.mobile_number,
        landlineNumber: user.landline_number,
        homeAddress: user.home_address,
        walletId: user.wallet_id,
        frozen: user.frozen,
      },
      wallet: snapshot,
      transactions: transactions.rows,
      cards: cards.rows,
    });
  })
);

adminRouter.get(
  '/wallets',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT w.id, w.frozen, u.email, u.full_name,
         COALESCE((SELECT SUM(amount_minor) FROM ledger_entries WHERE wallet_id = w.id), 0)::bigint AS balance,
         COALESCE((SELECT SUM(amount_minor) FROM holds WHERE wallet_id = w.id AND status = 'active'), 0)::bigint AS reserved
       FROM wallets w JOIN users u ON u.id = w.user_id ORDER BY balance DESC`
    );
    res.json({
      wallets: rows.map((row) => ({
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        frozen: row.frozen,
        balanceMinor: Number(row.balance),
        reservedMinor: Number(row.reserved),
        availableMinor: Number(row.balance) - Number(row.reserved),
      })),
    });
  })
);

adminRouter.post(
  '/wallets/:id/adjust',
  asyncHandler(async (req, res) => {
    const amountMinor = toMinor(req.body.amount);
    const direction = req.body.direction === 'debit' ? 'debit' : 'credit';
    const reason = String(req.body.reason ?? '').trim();
    if (amountMinor <= 0) {
      throw new HttpError(400, 'Enter an amount greater than zero.');
    }
    if (reason.length < 3) {
      throw new HttpError(400, 'Record a reason for this adjustment.');
    }

    const result = await withTransaction(async (client) => {
      await lockWallet(client, req.params.id);
      const before = await walletSnapshot(client, req.params.id);
      if (direction === 'debit' && before.available < amountMinor) {
        throw new HttpError(402, 'Debit would overdraw the available balance.');
      }
      const signed = direction === 'credit' ? amountMinor : -amountMinor;
      const transaction = await client.query(
        `INSERT INTO transactions (reference, user_id, type, direction, status, amount_minor, fee_minor, total_minor, method, destination, recipient, note, completed_at)
         VALUES ($1, (SELECT user_id FROM wallets WHERE id = $2), $3, $4, 'completed', $5, 0, $5, 'admin', 'wallet',
           '{"label":"Owner adjustment"}', $6, now()) RETURNING *`,
        [
          reference(),
          req.params.id,
          direction === 'credit' ? 'admin_credit' : 'admin_debit',
          direction === 'credit' ? 'in' : 'out',
          amountMinor,
          reason,
        ]
      );
      await postJournal(client, {
        transactionId: transaction.rows[0].id,
        memo: `Owner adjustment: ${reason}`,
        entries: [
          { walletId: req.params.id, amountMinor: signed },
          { system: 'sandbox_funding', amountMinor: -signed },
        ],
      });
      const after = await walletSnapshot(client, req.params.id);
      await writeAudit(client, {
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: direction === 'credit' ? 'wallet.credit' : 'wallet.debit',
        targetType: 'wallet',
        targetId: req.params.id,
        reason,
        balanceBefore: before.balance,
        balanceAfter: after.balance,
        metadata: { transactionId: transaction.rows[0].id, amountMinor },
      });
      await notify(
        client,
        transaction.rows[0].user_id,
        direction === 'credit' ? 'Funds added' : 'Funds removed',
        `Owner adjustment of GBP ${formatMinor(amountMinor)}. Reason: ${reason}.`
      );
      return { transaction: transaction.rows[0], wallet: after };
    });

    res.status(201).json(result);
  })
);

adminRouter.post(
  '/wallets/:id/reset',
  asyncHandler(async (req, res) => {
    const reason = String(req.body.reason ?? '').trim() || 'Sandbox reset';
    const result = await withTransaction(async (client) => {
      await lockWallet(client, req.params.id);
      const before = await walletSnapshot(client, req.params.id);
      if (before.available === 0) {
        return { wallet: before, resetMinor: 0 };
      }
      const transaction = await client.query(
        `INSERT INTO transactions (reference, user_id, type, direction, status, amount_minor, fee_minor, total_minor, method, destination, recipient, note, completed_at)
         VALUES ($1, (SELECT user_id FROM wallets WHERE id = $2), 'admin_reset', 'out', 'completed', $3, 0, $3, 'admin', 'wallet',
           '{"label":"Sandbox balance reset"}', $4, now()) RETURNING *`,
        [reference(), req.params.id, before.available, reason]
      );
      await postJournal(client, {
        transactionId: transaction.rows[0].id,
        memo: `Sandbox reset: ${reason}`,
        entries: [
          { walletId: req.params.id, amountMinor: -before.available },
          { system: 'sandbox_funding', amountMinor: before.available },
        ],
      });
      const after = await walletSnapshot(client, req.params.id);
      await writeAudit(client, {
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'wallet.reset',
        targetType: 'wallet',
        targetId: req.params.id,
        reason,
        balanceBefore: before.balance,
        balanceAfter: after.balance,
        metadata: { reservedPreserved: after.reserved },
      });
      return { wallet: after, resetMinor: before.available };
    });
    res.json(result);
  })
);

async function setWalletFrozen(req, frozen) {
  const { rows } = await query('UPDATE wallets SET frozen = $2 WHERE id = $1 RETURNING *', [
    req.params.id,
    frozen,
  ]);
  if (!rows[0]) {
    throw new HttpError(404, 'Wallet not found.');
  }
  await writeAudit(db, {
    actorId: req.user.id,
    actorEmail: req.user.email,
    action: frozen ? 'wallet.freeze' : 'wallet.unfreeze',
    targetType: 'wallet',
    targetId: req.params.id,
    reason: req.body.reason ?? null,
  });
  return rows[0];
}

adminRouter.post(
  '/wallets/:id/freeze',
  asyncHandler(async (req, res) => {
    res.json({ wallet: await setWalletFrozen(req, true) });
  })
);

adminRouter.post(
  '/wallets/:id/unfreeze',
  asyncHandler(async (req, res) => {
    res.json({ wallet: await setWalletFrozen(req, false) });
  })
);

adminRouter.post(
  '/payments',
  asyncHandler(async (req, res) => {
    const amountMinor = toMinor(req.body.amount);
    const method = ['bank_transfer', 'card', 'cash'].includes(req.body.method)
      ? req.body.method
      : 'bank_transfer';
    const note = String(req.body.reference ?? '').trim().slice(0, 140);

    if (amountMinor <= 0) {
      throw new HttpError(400, 'Enter an amount greater than zero.');
    }

    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT w.id, w.frozen, u.id AS user_id, u.full_name FROM wallets w
         JOIN users u ON u.id = w.user_id WHERE w.id = $1`,
        [req.body.walletId]
      );
      const wallet = rows[0];
      if (!wallet) {
        throw new HttpError(404, 'Wallet not found.');
      }
      if (wallet.frozen) {
        throw new HttpError(409, 'This wallet is frozen. Unfreeze it before adding a payment.');
      }

      await lockWallet(client, wallet.id);
      const before = await walletSnapshot(client, wallet.id);

      const transaction = await client.query(
        `INSERT INTO transactions (reference, user_id, type, direction, status, amount_minor, fee_minor, total_minor, method, destination, recipient, note, completed_at)
         VALUES ($1, $2, 'admin_payment', 'in', 'completed', $3, 0, $3, $4, 'wallet',
           '{"label":"Payment from Revolt"}', $5, now())
         RETURNING *`,
        [reference(), wallet.user_id, amountMinor, method, note || 'Owner payment']
      );

      await postJournal(client, {
        transactionId: transaction.rows[0].id,
        memo: `Owner payment: ${note || 'manual deposit'}`,
        entries: [
          { walletId: wallet.id, amountMinor },
          { system: 'sandbox_funding', amountMinor: -amountMinor },
        ],
      });

      const after = await walletSnapshot(client, wallet.id);
      await writeAudit(client, {
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'payment.add',
        targetType: 'wallet',
        targetId: wallet.id,
        reason: note || 'Owner payment',
        balanceBefore: before.balance,
        balanceAfter: after.balance,
        metadata: { transactionId: transaction.rows[0].id, amountMinor, method },
      });
      await notify(
        client,
        wallet.user_id,
        'Payment received',
        `GBP ${formatMinor(amountMinor)} was added to your wallet. Reference ${transaction.rows[0].reference}.`
      );

      return { transaction: transaction.rows[0], wallet: after };
    });

    res.status(201).json(result);
  })
);

adminRouter.get(
  '/payments',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT t.*, u.email, u.full_name FROM transactions t JOIN users u ON u.id = t.user_id
       WHERE t.type = 'admin_payment' ORDER BY t.created_at DESC LIMIT 50`
    );
    res.json({ payments: rows });
  })
);

adminRouter.get(
  '/approvals',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT t.*, u.email, u.full_name FROM transactions t JOIN users u ON u.id = t.user_id
       WHERE t.status IN ('pending', 'processing') ORDER BY t.created_at`
    );
    res.json({ approvals: rows });
  })
);

adminRouter.post(
  '/approvals/:id/approve',
  asyncHandler(async (req, res) => {
    const reason = String(req.body.reason ?? 'Approved in sandbox').slice(0, 200);
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT t.*, w.id AS wallet_id FROM transactions t JOIN wallets w ON w.user_id = t.user_id
         WHERE t.id = $1 FOR UPDATE`,
        [req.params.id]
      );
      const transaction = rows[0];
      if (!transaction) {
        throw new HttpError(404, 'Request not found.');
      }
      if (!['pending', 'processing'].includes(transaction.status)) {
        throw new HttpError(409, 'This request has already been handled.');
      }
      const before = await walletSnapshot(client, transaction.wallet_id);

      if (transaction.type === 'topup') {
        await postJournal(client, {
          transactionId: transaction.id,
          memo: `Top-up approved ${transaction.reference}`,
          entries: [
            { walletId: transaction.wallet_id, amountMinor: Number(transaction.amount_minor) },
            { system: 'sandbox_funding', amountMinor: -Number(transaction.amount_minor) },
          ],
        });
      } else {
        await releaseHold(client, transaction.id, 'captured');
        await postJournal(client, {
          transactionId: transaction.id,
          memo: `Approved ${transaction.reference}`,
          entries: [
            { walletId: transaction.wallet_id, amountMinor: -Number(transaction.total_minor) },
            { system: 'payout_clearing', amountMinor: Number(transaction.amount_minor) },
            { system: 'fee_income', amountMinor: Number(transaction.fee_minor) },
          ],
        });
      }

      const updated = await client.query(
        `UPDATE transactions SET status = 'completed', updated_at = now(), completed_at = now(), failure_reason = NULL
         WHERE id = $1 RETURNING *`,
        [transaction.id]
      );
      const after = await walletSnapshot(client, transaction.wallet_id);
      await writeAudit(client, {
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'approval.approve',
        targetType: 'transaction',
        targetId: transaction.id,
        reason,
        balanceBefore: before.balance,
        balanceAfter: after.balance,
        metadata: { reference: transaction.reference, type: transaction.type },
      });
      await notify(
        client,
        transaction.user_id,
        transaction.type === 'topup' ? 'Top-up completed' : 'Transfer completed',
        `Reference ${transaction.reference} is now completed.`
      );
      return updated.rows[0];
    });
    res.json({ transaction: result });
  })
);

adminRouter.post(
  '/approvals/:id/reject',
  asyncHandler(async (req, res) => {
    const reason = String(req.body.reason ?? '').trim();
    if (reason.length < 3) {
      throw new HttpError(400, 'Record a reason for the rejection.');
    }
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT t.*, w.id AS wallet_id FROM transactions t JOIN wallets w ON w.user_id = t.user_id
         WHERE t.id = $1 FOR UPDATE`,
        [req.params.id]
      );
      const transaction = rows[0];
      if (!transaction) {
        throw new HttpError(404, 'Request not found.');
      }
      if (!['pending', 'processing'].includes(transaction.status)) {
        throw new HttpError(409, 'This request has already been handled.');
      }
      await releaseHold(client, transaction.id, 'released');
      const updated = await client.query(
        `UPDATE transactions SET status = 'failed', failure_reason = $2, updated_at = now() WHERE id = $1 RETURNING *`,
        [transaction.id, reason]
      );
      await writeAudit(client, {
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'approval.reject',
        targetType: 'transaction',
        targetId: transaction.id,
        reason,
        metadata: { reference: transaction.reference },
      });
      await notify(
        client,
        transaction.user_id,
        'Request declined',
        `Reference ${transaction.reference} was declined. Reason: ${reason}.`
      );
      return updated.rows[0];
    });
    res.json({ transaction: result });
  })
);

adminRouter.post(
  '/transactions/:id/reverse',
  asyncHandler(async (req, res) => {
    const reason = String(req.body.reason ?? '').trim();
    if (reason.length < 3) {
      throw new HttpError(400, 'Record a reason for the reversal.');
    }
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query('SELECT * FROM transactions WHERE id = $1 FOR UPDATE', [
        req.params.id,
      ]);
      const original = rows[0];
      if (!original) {
        throw new HttpError(404, 'Transaction not found.');
      }
      if (original.status === 'reversed' || original.reversal_of) {
        throw new HttpError(409, 'This transaction is already reversed.');
      }
      if (!['completed', 'failed'].includes(original.status)) {
        throw new HttpError(409, 'Only completed transactions can be reversed.');
      }

      const entries = await client.query(
        'SELECT wallet_id, system_account, amount_minor FROM ledger_entries WHERE transaction_id = $1',
        [original.id]
      );
      if (!entries.rows.length) {
        throw new HttpError(409, 'This transaction has no ledger entries to reverse.');
      }

      for (const entry of entries.rows.filter((row) => row.wallet_id)) {
        const snapshot = await walletSnapshot(client, entry.wallet_id);
        if (snapshot.available + -Number(entry.amount_minor) < 0) {
          throw new HttpError(409, 'Reversal would overdraw a wallet. Adjust the balance first.');
        }
      }

      const reversal = await client.query(
        `INSERT INTO transactions (reference, user_id, type, direction, status, amount_minor, fee_minor, total_minor, method, destination, recipient, note, reversal_of, completed_at)
         VALUES ($1, $2, $3, $4, 'completed', $5, $6, $7, 'admin', 'wallet', '{"label":"Reversal"}', $8, $9, now())
         RETURNING *`,
        [
          reference(),
          original.user_id,
          `${original.type}_reversal`,
          original.direction === 'in' ? 'out' : 'in',
          original.amount_minor,
          original.fee_minor,
          original.total_minor,
          reason,
          original.id,
        ]
      );

      await postJournal(client, {
        transactionId: reversal.rows[0].id,
        memo: `Reversal of ${original.reference}`,
        entries: entries.rows.map((entry) => ({
          walletId: entry.wallet_id,
          system: entry.system_account,
          amountMinor: -Number(entry.amount_minor),
        })),
      });

      await client.query(`UPDATE transactions SET status = 'reversed', updated_at = now() WHERE id = $1`, [
        original.id,
      ]);
      await writeAudit(client, {
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'transaction.reverse',
        targetType: 'transaction',
        targetId: original.id,
        reason,
        metadata: { reversalId: reversal.rows[0].id, reference: original.reference },
      });
      await notify(
        client,
        original.user_id,
        'Transaction reversed',
        `Reference ${original.reference} was reversed. Reason: ${reason}.`
      );
      return { reversal: reversal.rows[0] };
    });
    res.json(result);
  })
);

adminRouter.get(
  '/transfers',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT t.*, u.email, u.full_name FROM transactions t JOIN users u ON u.id = t.user_id
       WHERE t.type LIKE 'transfer%' ORDER BY t.created_at DESC LIMIT 100`
    );
    res.json({ transfers: rows });
  })
);

adminRouter.get(
  '/cards',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT c.*, u.email, u.full_name FROM cards c JOIN users u ON u.id = c.user_id ORDER BY c.created_at DESC`
    );
    res.json({ cards: rows });
  })
);

adminRouter.get(
  '/fees',
  asyncHandler(async (req, res) => {
    const { rows } = await query('SELECT * FROM fee_settings ORDER BY type, destination NULLS FIRST');
    res.json({ fees: rows });
  })
);

adminRouter.put(
  '/fees/:id',
  asyncHandler(async (req, res) => {
    const mode = ['free', 'fixed', 'percentage', 'combined'].includes(req.body.mode) ? req.body.mode : 'free';
    const fixedMinor = req.body.fixedAmount ? toMinor(req.body.fixedAmount) : 0;
    const percentBps = Math.max(0, Math.round(Number(req.body.percent ?? 0) * 100));
    const { rows } = await query(
      `UPDATE fee_settings SET mode = $2, fixed_minor = $3, percent_bps = $4, active = $5, updated_at = now()
       WHERE id = $1 RETURNING *`,
      [req.params.id, mode, fixedMinor, percentBps, req.body.active !== false]
    );
    if (!rows[0]) {
      throw new HttpError(404, 'Fee setting not found.');
    }
    await writeAudit(db, {
      actorId: req.user.id,
      actorEmail: req.user.email,
      action: 'fee.update',
      targetType: 'fee_setting',
      targetId: req.params.id,
      metadata: rows[0],
    });
    res.json({ fee: rows[0] });
  })
);

adminRouter.get(
  '/fx',
  asyncHandler(async (req, res) => {
    const { rows } = await query('SELECT * FROM fx_settings WHERE id = 1');
    res.json({ fx: rows[0] });
  })
);

adminRouter.put(
  '/fx',
  asyncHandler(async (req, res) => {
    const rate = Number(req.body.rate);
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new HttpError(400, 'Enter a valid exchange rate.');
    }
    const { rows } = await query(
      'UPDATE fx_settings SET rate = $1, updated_at = now() WHERE id = 1 RETURNING *',
      [rate]
    );
    await writeAudit(db, {
      actorId: req.user.id,
      actorEmail: req.user.email,
      action: 'fx.update',
      targetType: 'fx_settings',
      targetId: '1',
      metadata: { rate },
    });
    res.json({ fx: rows[0] });
  })
);

async function reportData() {
  const totals = await query(
    `SELECT
       (SELECT COUNT(*)::int FROM users WHERE role = 'customer') AS customers,
       (SELECT COALESCE(SUM(amount_minor), 0)::bigint FROM ledger_entries WHERE wallet_id IS NOT NULL) AS wallet_total,
       (SELECT COALESCE(SUM(amount_minor), 0)::bigint FROM ledger_entries WHERE system_account = 'fee_income') AS fees,
       (SELECT COUNT(*)::int FROM transactions WHERE status IN ('pending', 'processing')) AS pending,
       (SELECT COUNT(*)::int FROM transactions) AS transactions`
  );
  const byType = await query(
    `SELECT type, COUNT(*)::int AS count, COALESCE(SUM(amount_minor), 0)::bigint AS total
     FROM transactions GROUP BY type ORDER BY count DESC`
  );
  return {
    totals: {
      customers: totals.rows[0].customers,
      walletTotalMinor: Number(totals.rows[0].wallet_total),
      feeIncomeMinor: Number(totals.rows[0].fees),
      pendingCount: totals.rows[0].pending,
      transactionCount: totals.rows[0].transactions,
    },
    byType: byType.rows.map((row) => ({ ...row, total: Number(row.total) })),
  };
}

adminRouter.get(
  '/reports',
  asyncHandler(async (req, res) => {
    res.json(await reportData());
  })
);

adminRouter.get(
  '/reports/export',
  asyncHandler(async (req, res) => {
    const report = await reportData();
    if (req.query.format === 'pdf') {
      const pdf = buildPdf([
        { text: 'Revolt Bank Wallet — Sandbox report', size: 18, bold: true },
        { text: `Generated ${new Date().toISOString()}`, size: 10, muted: true, gapBefore: 4 },
        { text: `Customers: ${report.totals.customers}`, gapBefore: 18 },
        { text: `Wallet total: GBP ${formatMinor(report.totals.walletTotalMinor)}` },
        { text: `Fee income: GBP ${formatMinor(report.totals.feeIncomeMinor)}` },
        { text: `Pending approvals: ${report.totals.pendingCount}` },
        { text: `Transactions: ${report.totals.transactionCount}` },
        ...report.byType.map((row) => ({
          text: `${row.type}: ${row.count} transactions, GBP ${formatMinor(row.total)}`,
          gapBefore: 6,
        })),
      ]);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="revolt-report.pdf"');
      return res.send(pdf);
    }
    const csv = toCsv(report.byType, [
      { label: 'Type', value: (row) => row.type },
      { label: 'Count', value: (row) => row.count },
      { label: 'Total (GBP)', value: (row) => formatMinor(row.total) },
    ]);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="revolt-report.csv"');
    return res.send(csv);
  })
);

adminRouter.get(
  '/audit',
  asyncHandler(async (req, res) => {
    const { rows } = await query('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 200');
    res.json({ audit: rows });
  })
);

adminRouter.get(
  '/audit/export',
  asyncHandler(async (req, res) => {
    const { rows } = await query('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 5000');
    if (req.query.format === 'pdf') {
      const pdf = buildPdf([
        { text: 'Revolt Bank Wallet — Audit log', size: 18, bold: true },
        { text: `Generated ${new Date().toISOString()}`, size: 10, muted: true, gapBefore: 4 },
        ...rows.slice(0, 30).map((row) => ({
          text: `${new Date(row.created_at).toISOString()} ${row.actor_email ?? 'system'} ${row.action} ${row.reason ?? ''}`,
          size: 9,
          gapBefore: 6,
        })),
      ]);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="revolt-audit.pdf"');
      return res.send(pdf);
    }
    const csv = toCsv(rows, [
      { label: 'Time', value: (row) => new Date(row.created_at).toISOString() },
      { label: 'Actor', value: (row) => row.actor_email ?? '' },
      { label: 'Action', value: (row) => row.action },
      { label: 'Target', value: (row) => `${row.target_type ?? ''}:${row.target_id ?? ''}` },
      { label: 'Reason', value: (row) => row.reason ?? '' },
      { label: 'Balance before', value: (row) => (row.balance_before == null ? '' : formatMinor(row.balance_before)) },
      { label: 'Balance after', value: (row) => (row.balance_after == null ? '' : formatMinor(row.balance_after)) },
    ]);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="revolt-audit.csv"');
    return res.send(csv);
  })
);
