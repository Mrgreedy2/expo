import express from 'express';

import { db, query, withTransaction } from '../db.js';
import { requireUser } from '../lib/auth.js';
import { HttpError, asyncHandler } from '../lib/http.js';
import {
  feeFor,
  formatMinor,
  fxQuote,
  fxRate,
  lockWallet,
  notify,
  placeHold,
  postJournal,
  reference,
  toMinor,
  walletSnapshot,
} from '../lib/ledger.js';

export const transfersRouter = express.Router();

const ROUTE_TYPES = {
  internal: 'transfer_internal',
  domestic: 'transfer_domestic',
  international: 'transfer_international',
};

function maskAccount(value) {
  const text = String(value ?? '');
  return text.length <= 4 ? text : `${'*'.repeat(text.length - 4)}${text.slice(-4)}`;
}

async function quoteFor(db, { route, amountMinor, destination }) {
  const type = ROUTE_TYPES[route];
  if (!type) {
    throw new HttpError(400, 'Choose a valid transfer route.');
  }
  const fee = await feeFor(db, { type, method: 'wallet', destination, amountMinor });
  const quote = {
    route,
    amountMinor,
    feeMinor: fee,
    totalMinor: amountMinor + fee,
    feeLabel: `GBP ${formatMinor(fee)}`,
  };
  if (route === 'international') {
    const rate = await fxRate(db);
    quote.fx = { ...fxQuote(rate), recipientAmountMinor: Math.round(amountMinor * rate.rate) };
  }
  return quote;
}

transfersRouter.get(
  '/quote',
  requireUser,
  asyncHandler(async (req, res) => {
    const amountMinor = toMinor(req.query.amount ?? '0');
    const route = String(req.query.route ?? 'internal');
    if (amountMinor <= 0) {
      throw new HttpError(400, 'Enter an amount greater than zero.');
    }
    res.json({ quote: await quoteFor(db, { route, amountMinor, destination: req.query.destination }) });
  })
);

transfersRouter.post(
  '/transfers',
  requireUser,
  asyncHandler(async (req, res) => {
    const route = String(req.body.route ?? 'internal');
    const amountMinor = toMinor(req.body.amount);
    const idempotencyKey = req.body.idempotencyKey ? String(req.body.idempotencyKey) : null;
    const note = String(req.body.note ?? '').slice(0, 140);

    if (amountMinor <= 0) {
      throw new HttpError(400, 'Enter an amount greater than zero.');
    }

    const existing = idempotencyKey
      ? await query('SELECT * FROM transactions WHERE user_id = $1 AND idempotency_key = $2', [
          req.user.id,
          idempotencyKey,
        ])
      : { rows: [] };
    if (existing.rows[0]) {
      return res.status(200).json({ transaction: existing.rows[0], duplicate: true });
    }

    if (route === 'internal') {
      const email = String(req.body.recipientEmail ?? '').trim().toLowerCase();
      const recipient = await query(
        `SELECT u.*, w.id AS wallet_id, w.frozen AS wallet_frozen
         FROM users u JOIN wallets w ON w.user_id = u.id WHERE u.email = $1`,
        [email]
      );
      const target = recipient.rows[0];
      if (!target) {
        throw new HttpError(404, 'No Revolt customer uses that email yet.');
      }
      if (target.id === req.user.id) {
        throw new HttpError(400, 'You cannot send money to your own wallet.');
      }
      if (target.wallet_frozen) {
        throw new HttpError(409, 'The recipient wallet is frozen.');
      }

      const transaction = await withTransaction(async (client) => {
        const sender = await lockWallet(client, req.user.wallet_id);
        if (sender.frozen) {
          throw new HttpError(403, 'Your wallet is frozen. Contact support.');
        }
        const quote = await quoteFor(client, { route, amountMinor });
        const snapshot = await walletSnapshot(client, req.user.wallet_id);
        if (snapshot.available < quote.totalMinor) {
          throw new HttpError(402, 'Not enough available balance for this transfer.');
        }

        const inserted = await client.query(
          `INSERT INTO transactions (reference, user_id, counterparty_user_id, type, direction, status, amount_minor, fee_minor, total_minor, method, destination, recipient, note, idempotency_key, completed_at)
           VALUES ($1, $2, $3, 'transfer_internal', 'out', 'completed', $4, $5, $6, 'wallet', 'wallet',
             $7, $8, $9, now())
           RETURNING *`,
          [
            reference(),
            req.user.id,
            target.id,
            amountMinor,
            quote.feeMinor,
            quote.totalMinor,
            JSON.stringify({ label: target.full_name, email: target.email }),
            note,
            idempotencyKey,
          ]
        );

        await postJournal(client, {
          transactionId: inserted.rows[0].id,
          memo: `Internal transfer ${inserted.rows[0].reference}`,
          entries: [
            { walletId: req.user.wallet_id, amountMinor: -quote.totalMinor },
            { walletId: target.wallet_id, amountMinor: amountMinor },
            { system: 'fee_income', amountMinor: quote.feeMinor },
          ],
        });

        await notify(
          client,
          req.user.id,
          'Transfer completed',
          `You sent GBP ${formatMinor(amountMinor)} to ${target.full_name}. Reference ${inserted.rows[0].reference}.`
        );
        await notify(
          client,
          target.id,
          'Money received',
          `${req.user.full_name} sent you GBP ${formatMinor(amountMinor)}. Reference ${inserted.rows[0].reference}.`
        );

        return inserted.rows[0];
      });

      return res.status(201).json({ transaction, quote: await quoteFor(db, { route, amountMinor }) });
    }

    const beneficiaryResult = await query(
      'SELECT * FROM beneficiaries WHERE id = $1 AND user_id = $2',
      [req.body.beneficiaryId, req.user.id]
    );
    const beneficiary = beneficiaryResult.rows[0];
    if (!beneficiary) {
      throw new HttpError(404, 'Choose a saved beneficiary first.');
    }
    if (route === 'domestic' && beneficiary.route !== 'domestic') {
      throw new HttpError(400, 'This beneficiary is not set up for UK bank transfers.');
    }
    if (route === 'international' && beneficiary.route !== 'international') {
      throw new HttpError(400, 'This beneficiary is not set up for international transfers.');
    }

    const quote = await quoteFor(db, {
      route,
      amountMinor,
      destination: beneficiary.country ?? 'GB',
    });

    if (route === 'international' && req.body.quotedRate) {
      const rate = await fxRate(db);
      const accepted = Number(req.body.quotedRate);
      const expiresAt = req.body.quoteExpiresAt ? new Date(req.body.quoteExpiresAt) : null;
      if (Math.abs(accepted - rate.rate) > 0.000001 || !expiresAt || expiresAt.getTime() < Date.now()) {
        return res.status(409).json({
          error: 'The exchange rate changed. Confirm the updated quote to continue.',
          quote: { ...quote, fx: { ...fxQuote(rate), recipientAmountMinor: Math.round(amountMinor * rate.rate) } },
        });
      }
    }

    const transaction = await withTransaction(async (client) => {
      const sender = await lockWallet(client, req.user.wallet_id);
      if (sender.frozen) {
        throw new HttpError(403, 'Your wallet is frozen. Contact support.');
      }
      const snapshot = await walletSnapshot(client, req.user.wallet_id);
      if (snapshot.available < quote.totalMinor) {
        throw new HttpError(402, 'Not enough available balance for this transfer.');
      }

      const inserted = await client.query(
        `INSERT INTO transactions (reference, user_id, type, direction, status, amount_minor, fee_minor, total_minor, method, destination, recipient, note, fx, idempotency_key)
         VALUES ($1, $2, $3, 'out', 'processing', $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING *`,
        [
          reference(),
          req.user.id,
          ROUTE_TYPES[route],
          amountMinor,
          quote.feeMinor,
          quote.totalMinor,
          'bank_transfer',
          beneficiary.country ?? 'GB',
          JSON.stringify({
            label: beneficiary.name,
            bank: beneficiary.bank_name,
            account: maskAccount(beneficiary.account_number),
            country: beneficiary.country,
            currency: beneficiary.currency,
          }),
          note,
          quote.fx ? JSON.stringify(quote.fx) : null,
          idempotencyKey,
        ]
      );

      await placeHold(client, {
        walletId: req.user.wallet_id,
        transactionId: inserted.rows[0].id,
        amountMinor: quote.totalMinor,
      });
      await notify(
        client,
        req.user.id,
        'Transfer is processing',
        `GBP ${formatMinor(quote.totalMinor)} is reserved for ${beneficiary.name}. Reference ${inserted.rows[0].reference}.`
      );
      return inserted.rows[0];
    });

    return res.status(201).json({ transaction, quote });
  })
);

transfersRouter.get(
  '/beneficiaries',
  requireUser,
  asyncHandler(async (req, res) => {
    const { rows } = await query('SELECT * FROM beneficiaries WHERE user_id = $1 ORDER BY created_at DESC', [
      req.user.id,
    ]);
    res.json({ beneficiaries: rows });
  })
);

function validateBeneficiary(body) {
  const name = String(body.name ?? '').trim();
  const route = body.route === 'international' ? 'international' : 'domestic';
  if (name.length < 2) {
    throw new HttpError(400, 'Enter the beneficiary name.');
  }
  if (route === 'domestic') {
    const sortCode = String(body.sortCode ?? '').replace(/\D/g, '');
    const accountNumber = String(body.accountNumber ?? '').replace(/\D/g, '');
    if (sortCode.length !== 6 || accountNumber.length !== 8) {
      throw new HttpError(400, 'UK transfers need a 6-digit sort code and an 8-digit account number.');
    }
    return {
      name,
      route,
      bankName: String(body.bankName ?? '').trim(),
      sortCode,
      accountNumber,
      country: 'GB',
      address: null,
      currency: 'GBP',
    };
  }
  const country = String(body.country ?? '').trim().toUpperCase();
  if (country.length !== 2) {
    throw new HttpError(400, 'Choose the destination country for international transfers.');
  }
  const address = String(body.address ?? '').trim();
  if (address.length < 6) {
    throw new HttpError(400, 'International transfers require the beneficiary address.');
  }
  return {
    name,
    route,
    bankName: String(body.bankName ?? '').trim(),
    sortCode: null,
    accountNumber: String(body.accountNumber ?? '').trim(),
    country,
    address,
    currency: String(body.currency ?? 'AED').toUpperCase(),
  };
}

transfersRouter.post(
  '/beneficiaries',
  requireUser,
  asyncHandler(async (req, res) => {
    const data = validateBeneficiary(req.body);
    const { rows } = await query(
      `INSERT INTO beneficiaries (user_id, name, route, bank_name, sort_code, account_number, country, address, currency)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        req.user.id,
        data.name,
        data.route,
        data.bankName,
        data.sortCode,
        data.accountNumber,
        data.country,
        data.address,
        data.currency,
      ]
    );
    res.status(201).json({ beneficiary: rows[0] });
  })
);

transfersRouter.put(
  '/beneficiaries/:id',
  requireUser,
  asyncHandler(async (req, res) => {
    const data = validateBeneficiary(req.body);
    const { rows } = await query(
      `UPDATE beneficiaries SET name = $3, route = $4, bank_name = $5, sort_code = $6, account_number = $7,
         country = $8, address = $9, currency = $10
       WHERE id = $1 AND user_id = $2 RETURNING *`,
      [
        req.params.id,
        req.user.id,
        data.name,
        data.route,
        data.bankName,
        data.sortCode,
        data.accountNumber,
        data.country,
        data.address,
        data.currency,
      ]
    );
    if (!rows[0]) {
      throw new HttpError(404, 'Beneficiary not found.');
    }
    res.json({ beneficiary: rows[0] });
  })
);

transfersRouter.delete(
  '/beneficiaries/:id',
  requireUser,
  asyncHandler(async (req, res) => {
    const { rowCount } = await query('DELETE FROM beneficiaries WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.user.id,
    ]);
    if (!rowCount) {
      throw new HttpError(404, 'Beneficiary not found.');
    }
    res.json({ message: 'Beneficiary removed.' });
  })
);
