import express from 'express';

import { db, migrate, pool } from './db.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { cardsRouter } from './routes/cards.js';
import { transfersRouter } from './routes/transfers.js';
import { walletRouter } from './routes/wallet.js';
import { seed } from './seed.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:8081,http://localhost:3000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  req.db = db;
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', sandbox: process.env.SANDBOX_MODE !== 'false' });
  } catch (error) {
    res.status(503).json({ status: 'degraded', error: error.message });
  }
});

app.use('/api/auth', authRouter);
app.use('/api', walletRouter);
app.use('/api', transfersRouter);
app.use('/api', cardsRouter);
app.use('/api/admin', adminRouter);

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }
  const status = error.status ?? 500;
  if (status >= 500) {
    console.error(error);
  }
  return res.status(status).json({ error: error.message ?? 'Something went wrong.' });
});

const port = Number(process.env.PORT ?? 8000);

migrate()
  .then(seed)
  .then(() => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`[api] listening on 0.0.0.0:${port}`);
    });
  })
  .catch((error) => {
    console.error('[api] failed to start', error);
    process.exit(1);
  });
