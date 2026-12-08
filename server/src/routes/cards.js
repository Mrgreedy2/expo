import express from 'express';

import { query, withTransaction } from '../db.js';
import { requireUser } from '../lib/auth.js';
import { HttpError, asyncHandler } from '../lib/http.js';

export const cardsRouter = express.Router();

cardsRouter.get(
  '/cards',
  requireUser,
  asyncHandler(async (req, res) => {
    const { rows } = await query('SELECT * FROM cards WHERE user_id = $1 ORDER BY created_at', [req.user.id]);
    const activity = await query(
      `SELECT a.*, c.id AS card_id FROM card_activity a JOIN cards c ON c.id = a.card_id
       WHERE c.user_id = $1 ORDER BY a.created_at DESC LIMIT 30`,
      [req.user.id]
    );
    res.json({
      cards: rows.map((card) => ({
        id: card.id,
        kind: card.kind,
        brand: card.brand,
        last4: card.last4,
        expiry: card.expiry,
        holder: card.holder,
        status: card.status,
        creditLimitMinor: Number(card.credit_limit_minor),
        outstandingMinor: Number(card.outstanding_minor),
        availableCreditMinor: Number(card.credit_limit_minor) - Number(card.outstanding_minor),
        controls: card.controls,
        activity: activity.rows
          .filter((item) => item.card_id === card.id)
          .map((item) => ({
            id: item.id,
            merchant: item.merchant,
            amountMinor: Number(item.amount_minor),
            status: item.status,
            createdAt: item.created_at,
          })),
      })),
    });
  })
);

async function setStatus(req, status) {
  const { rows } = await query(
    'UPDATE cards SET status = $3 WHERE id = $1 AND user_id = $2 RETURNING *',
    [req.params.id, req.user.id, status]
  );
  if (!rows[0]) {
    throw new HttpError(404, 'Card not found.');
  }
  return rows[0];
}

cardsRouter.post(
  '/cards/:id/freeze',
  requireUser,
  asyncHandler(async (req, res) => {
    res.json({ card: await setStatus(req, 'frozen') });
  })
);

cardsRouter.post(
  '/cards/:id/unfreeze',
  requireUser,
  asyncHandler(async (req, res) => {
    res.json({ card: await setStatus(req, 'active') });
  })
);

cardsRouter.patch(
  '/cards/:id/controls',
  requireUser,
  asyncHandler(async (req, res) => {
    const allowed = ['online', 'contactless', 'international'];
    const controls = Object.fromEntries(
      Object.entries(req.body.controls ?? {}).filter(([key]) => allowed.includes(key))
    );
    const { rows } = await query(
      'UPDATE cards SET controls = controls || $3::jsonb WHERE id = $1 AND user_id = $2 RETURNING *',
      [req.params.id, req.user.id, JSON.stringify(controls)]
    );
    if (!rows[0]) {
      throw new HttpError(404, 'Card not found.');
    }
    res.json({ card: rows[0] });
  })
);

cardsRouter.post(
  '/cards/:id/pay',
  requireUser,
  asyncHandler(async (req, res) => {
    const amountMinor = Math.round(Number(req.body.amount ?? 0) * 100);
    if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
      throw new HttpError(400, 'Enter a valid payment amount.');
    }
    const card = await withTransaction(async (client) => {
      const { rows } = await client.query('SELECT * FROM cards WHERE id = $1 AND user_id = $2 FOR UPDATE', [
        req.params.id,
        req.user.id,
      ]);
      const found = rows[0];
      if (!found) {
        throw new HttpError(404, 'Card not found.');
      }
      if (found.status !== 'active') {
        throw new HttpError(409, 'This card is frozen.');
      }
      const outstanding = Number(found.outstanding_minor);
      if (outstanding + amountMinor > Number(found.credit_limit_minor)) {
        throw new HttpError(402, 'This payment exceeds the available credit.');
      }
      const updated = await client.query(
        'UPDATE cards SET outstanding_minor = outstanding_minor + $2 WHERE id = $1 RETURNING *',
        [found.id, amountMinor]
      );
      await client.query(
        `INSERT INTO card_activity (card_id, merchant, amount_minor, status) VALUES ($1, $2, $3, 'completed')`,
        [found.id, 'Card repayment', -amountMinor]
      );
      return updated.rows[0];
    });
    res.json({ card });
  })
);
