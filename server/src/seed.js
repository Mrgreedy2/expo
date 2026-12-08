import { pool } from './db.js';
import { hashPassword, normalizeEmail } from './lib/auth.js';
import { postJournal, reference } from './lib/ledger.js';

const OWNER_EMAIL = normalizeEmail(process.env.OWNER_EMAIL ?? 'owner@revoltwallet.test');
const OWNER_PASSWORD = process.env.OWNER_PASSWORD ?? 'RevoltOwner!23';
const OWNER_MFA_SECRET = process.env.OWNER_MFA_SECRET ?? 'JBSWY3DPEHPK3PXP';
const DEMO_EMAIL = 'demo@revoltwallet.test';

const FEES = [
  { type: 'transfer_internal', method: 'wallet', destination: null, mode: 'free', fixed: 0, bps: 0 },
  { type: 'transfer_domestic', method: 'wallet', destination: 'GB', mode: 'fixed', fixed: 250, bps: 0 },
  { type: 'transfer_international', method: 'wallet', destination: null, mode: 'combined', fixed: 300, bps: 50 },
  { type: 'withdrawal', method: 'bank_transfer', destination: null, mode: 'fixed', fixed: 100, bps: 0 },
  { type: 'topup', method: null, destination: null, mode: 'free', fixed: 0, bps: 0 },
];

async function ensureUser(
  client,
  { email, password, fullName, role, mfaSecret, mfaEnabled, verified, mobileNumber, landlineNumber, homeAddress }
) {
  const existing = await client.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rows[0]) {
    return existing.rows[0].id;
  }
  const inserted = await client.query(
    `INSERT INTO users (email, password_hash, full_name, role, email_verified, mfa_secret, mfa_enabled,
       mobile_number, landline_number, home_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [
      email,
      hashPassword(password),
      fullName,
      role,
      verified,
      mfaSecret ?? null,
      mfaEnabled ?? false,
      mobileNumber ?? null,
      landlineNumber ?? null,
      homeAddress ?? null,
    ]
  );
  return inserted.rows[0]?.id ?? null;
}

async function ensureWallet(client, userId) {
  const existing = await client.query('SELECT id FROM wallets WHERE user_id = $1', [userId]);
  if (existing.rows[0]) {
    return existing.rows[0].id;
  }
  const inserted = await client.query('INSERT INTO wallets (user_id) VALUES ($1) RETURNING id', [userId]);
  return inserted.rows[0].id;
}

async function seedDemoCustomer(client, customerId, walletId) {
  const funded = await client.query('SELECT COUNT(*)::int AS count FROM transactions WHERE user_id = $1', [
    customerId,
  ]);
  if (funded.rows[0].count > 0) {
    return;
  }

  const funding = await client.query(
    `INSERT INTO transactions (reference, user_id, type, direction, status, amount_minor, fee_minor, total_minor, method, destination, recipient, note, completed_at)
     VALUES ($1, $2, 'topup', 'in', 'completed', 250000, 0, 250000, 'bank_transfer', 'wallet', '{"label":"Opening top-up"}', 'Sandbox opening balance', now())
     RETURNING *`,
    [reference(), customerId]
  );
  await postJournal(client, {
    transactionId: funding.rows[0].id,
    memo: 'Sandbox opening balance',
    entries: [
      { walletId, amountMinor: 250000 },
      { system: 'sandbox_funding', amountMinor: -250000 },
    ],
  });

  const spend = [
    ['Groceries at Tesco', -4230],
    ['Salary — Northwind Ltd', 185000],
    ['Coffee at Pret', -385],
  ];
  for (const [title, amount] of spend) {
    const created = await client.query(
      `INSERT INTO transactions (reference, user_id, type, direction, status, amount_minor, fee_minor, total_minor, method, destination, recipient, note, completed_at)
       VALUES ($1, $2, $3, $4, 'completed', $5, 0, $5, 'card', 'wallet', $6, '', now())
       RETURNING *`,
      [
        reference(),
        customerId,
        amount > 0 ? 'topup' : 'card_payment',
        amount > 0 ? 'in' : 'out',
        Math.abs(amount),
        JSON.stringify({ label: title }),
      ]
    );
    await postJournal(client, {
      transactionId: created.rows[0].id,
      memo: title,
      entries:
        amount > 0
          ? [
              { walletId, amountMinor: amount },
              { system: 'sandbox_funding', amountMinor: -amount },
            ]
          : [
              { walletId, amountMinor: -Math.abs(amount) },
              { system: 'payout_clearing', amountMinor: Math.abs(amount) },
            ],
    });
  }
}

async function seedCards(client, customerId) {
  const existing = await client.query('SELECT COUNT(*)::int AS count FROM cards WHERE user_id = $1', [customerId]);
  if (existing.rows[0].count > 0) {
    return;
  }

  const cards = [
    ['virtual', 'VISA', '4821', '09/29', 0, 0],
    ['debit', 'VISA', '4412', '11/28', 0, 0],
    ['credit', 'Mastercard', '7712', '04/29', 150000, 32000],
  ];
  for (const [kind, brand, last4, expiry, limit, outstanding] of cards) {
    const created = await client.query(
      `INSERT INTO cards (user_id, kind, brand, last4, expiry, holder, credit_limit_minor, outstanding_minor)
       VALUES ($1, $2, $3, $4, $5, 'AYESHA MALIK', $6, $7) RETURNING *`,
      [customerId, kind, brand, last4, expiry, limit, outstanding]
    );
    if (kind === 'credit') {
      await client.query(
        `INSERT INTO card_activity (card_id, merchant, amount_minor) VALUES ($1, 'Amazon UK', -18500), ($1, 'Uber', -2340)`,
        [created.rows[0].id]
      );
    }
  }
}

async function seedBeneficiaries(client, customerId) {
  const existing = await client.query('SELECT COUNT(*)::int AS count FROM beneficiaries WHERE user_id = $1', [
    customerId,
  ]);
  if (existing.rows[0].count > 0) {
    return;
  }
  await client.query(
    `INSERT INTO beneficiaries (user_id, name, route, bank_name, sort_code, account_number, country, address, currency)
     VALUES ($1, 'James Carter', 'domestic', 'Barclays', '203045', '30986421', 'GB', NULL, 'GBP'),
            ($1, 'Mariam Al Nuaimi', 'international', 'Emirates NBD', NULL, 'AE070331234567890123456', 'AE', 'Marina Walk, Dubai', 'AED')`,
    [customerId]
  );
}

export async function seed() {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(918273)');

    await client.query(
      `INSERT INTO fx_settings (id, base, quote, rate) VALUES (1, 'GBP', 'AED', 4.62)
       ON CONFLICT (id) DO NOTHING`
    );

    const feeCount = await client.query('SELECT COUNT(*)::int AS count FROM fee_settings');
    if (feeCount.rows[0].count === 0) {
      for (const fee of FEES) {
        await client.query(
          `INSERT INTO fee_settings (type, method, destination, mode, fixed_minor, percent_bps)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [fee.type, fee.method, fee.destination, fee.mode, fee.fixed, fee.bps]
        );
      }
    }

    const ownerId = await ensureUser(client, {
      email: OWNER_EMAIL,
      password: OWNER_PASSWORD,
      fullName: 'Owner Admin',
      role: 'owner',
      mfaSecret: OWNER_MFA_SECRET,
      mfaEnabled: true,
      verified: true,
    });
    if (ownerId) {
      await ensureWallet(client, ownerId);
    }

    const customerId = await ensureUser(client, {
      email: DEMO_EMAIL,
      password: 'DemoPass123!',
      fullName: 'Ayesha Malik',
      role: 'customer',
      verified: true,
      mobileNumber: '447700900123',
      landlineNumber: '2079460018',
      homeAddress: '12 Marlow Street, London, E1 6TX',
    });
    if (customerId) {
      const walletId = await ensureWallet(client, customerId);
      await seedDemoCustomer(client, customerId, walletId);
      await seedCards(client, customerId);
      await seedBeneficiaries(client, customerId);
      const notifications = await client.query(
        'SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1',
        [customerId]
      );
      if (notifications.rows[0].count === 0) {
        await client.query(
          `INSERT INTO notifications (user_id, title, body) VALUES ($1, 'Welcome to Revolt Bank Wallet', 'Your sandbox wallet is ready. All activity is simulated.')`,
          [customerId]
        );
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(918273)').catch(() => {});
    client.release();
  }
}

export const demoCredentials = {
  customer: { email: DEMO_EMAIL, password: 'DemoPass123!' },
  owner: { email: OWNER_EMAIL, password: OWNER_PASSWORD },
};
