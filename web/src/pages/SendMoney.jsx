import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { api, money } from '../api.js';

const routes = [
  { id: 'internal', label: 'Revolt customer', hint: 'Instant wallet to wallet' },
  { id: 'domestic', label: 'UK bank transfer', hint: 'Sort code and account number' },
  { id: 'international', label: 'International', hint: 'FX quote with expiry' },
];

const delivery = {
  internal: 'Instant',
  domestic: 'Within 1 business day',
  international: '1–2 business days after approval',
};

export default function SendMoney() {
  const [route, setRoute] = useState('internal');
  const [email, setEmail] = useState('');
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [beneficiaryId, setBeneficiaryId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    api('/beneficiaries')
      .then((data) => setBeneficiaries(data.beneficiaries))
      .catch(() => {});
  }, []);

  const options = useMemo(
    () => beneficiaries.filter((item) => item.route === (route === 'domestic' ? 'domestic' : 'international')),
    [beneficiaries, route]
  );

  useEffect(() => {
    if (route === 'internal') {
      setBeneficiaryId('');
      return;
    }
    if (options.length && !options.some((item) => item.id === beneficiaryId)) {
      setBeneficiaryId(options[0].id);
    }
  }, [options, route, beneficiaryId]);

  const selectedBeneficiary = beneficiaries.find((item) => item.id === beneficiaryId);

  useEffect(() => {
    const numeric = Number(amount);
    if (!numeric || numeric <= 0 || (route !== 'internal' && !beneficiaryId)) {
      setQuote(null);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ route, amount });
      if (selectedBeneficiary?.country) query.set('destination', selectedBeneficiary.country);
      api(`/quote?${query.toString()}`)
        .then((data) => {
          if (!active) return;
          setQuote(data.quote);
          setQuoteError('');
        })
        .catch((requestError) => active && setQuoteError(requestError.message));
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [amount, route, beneficiaryId, selectedBeneficiary?.country]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = { route, amount, note, idempotencyKey };
      if (route === 'internal') {
        body.recipientEmail = email;
      } else {
        body.beneficiaryId = beneficiaryId;
      }
      if (route === 'international' && quote?.fx) {
        body.quotedRate = quote.fx.rate;
        body.quoteExpiresAt = quote.fx.expiresAt;
      }
      const data = await api('/transfers', { method: 'POST', body });
      setResult(data.transaction);
    } catch (requestError) {
      if (requestError.status === 409 && requestError.data?.quote) {
        setQuote(requestError.data.quote);
        setError(`${requestError.message} Confirm the updated quote below.`);
        setIdempotencyKey(crypto.randomUUID());
      } else {
        setError(requestError.message);
      }
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <h1 style={{ fontSize: 26 }}>Transfer submitted</h1>
            <p>Reference {result.reference}</p>
          </div>
        </div>
        <section className="card">
          <div className="summary">
            <div className="summary-row">
              <span>Status</span>
              <strong>{result.status}</strong>
            </div>
            <div className="summary-row">
              <span>Recipient</span>
              <strong>{result.recipient?.label ?? 'Wallet'}</strong>
            </div>
            <div className="summary-row">
              <span>Send amount</span>
              <strong>{money(result.amountMinor)}</strong>
            </div>
            <div className="summary-row">
              <span>Fee</span>
              <strong>{money(result.feeMinor)}</strong>
            </div>
            <div className="summary-row summary-total">
              <span>Total debit</span>
              <strong>{money(result.totalMinor)}</strong>
            </div>
          </div>

          <div className="row-actions" style={{ marginTop: 18 }}>
            <a className="btn btn-navy btn-sm" href={`/api/transactions/${result.id}/receipt.png`}>
              Receipt PNG
            </a>
            <a className="btn btn-ghost btn-sm" href={`/api/transactions/${result.id}/receipt.pdf`}>
              Receipt PDF
            </a>
            <Link className="btn btn-ghost btn-sm" to="/app/activity">
              View activity
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 26 }}>Send money</h1>
          <p>Choose a route. Fees and FX quotes are locked when you confirm.</p>
        </div>
      </div>

      <div className="split">
        <section className="card">
          <form onSubmit={submit}>
            <div className="field">
              <label>Route</label>
              <div className="chip-row">
                {routes.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`chip ${route === item.id ? 'selected' : ''}`}
                    onClick={() => {
                      setRoute(item.id);
                      setError('');
                      setQuote(null);
                    }}>
                    {item.label}
                  </button>
                ))}
              </div>
              <span className="hint">{routes.find((item) => item.id === route)?.hint}</span>
            </div>

            {route === 'internal' ? (
              <div className="field">
                <label htmlFor="email">Recipient email</label>
                <input
                  id="email"
                  className="input"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="customer@example.com"
                  required
                />
              </div>
            ) : (
              <div className="field">
                <label htmlFor="beneficiary">Beneficiary</label>
                <select
                  id="beneficiary"
                  className="input"
                  value={beneficiaryId}
                  onChange={(event) => setBeneficiaryId(event.target.value)}
                  required>
                  <option value="">Choose a beneficiary</option>
                  {options.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {item.bankName || item.country}
                    </option>
                  ))}
                </select>
                {options.length === 0 ? (
                  <span className="hint">
                    No {route === 'domestic' ? 'UK' : 'international'} beneficiaries yet.{' '}
                    <Link to="/app/beneficiaries">Add one</Link>.
                  </span>
                ) : null}
              </div>
            )}

            <div className="field">
              <label htmlFor="amount">Amount (GBP)</label>
              <input
                id="amount"
                className="input"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value.replace(/[^0-9.]/g, ''))}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="note">Note (optional)</label>
              <input
                id="note"
                className="input"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={140}
              />
            </div>

            {quoteError ? <p className="error">{quoteError}</p> : null}
            {error ? <p className="error">{error}</p> : null}

            <button className="btn btn-primary btn-block" type="submit" disabled={busy || !quote}>
              {busy ? 'Sending…' : 'Confirm transfer'}
            </button>
          </form>
        </section>

        <section className="card">
          <h3>Quote</h3>
          {quote ? (
            <div className="summary" style={{ marginTop: 14 }}>
              <div className="summary-row">
                <span>Send amount</span>
                <strong>{money(quote.amountMinor)}</strong>
              </div>
              <div className="summary-row">
                <span>Transaction fee</span>
                <strong>{money(quote.feeMinor)}</strong>
              </div>
              <div className="summary-row summary-total">
                <span>Total debit</span>
                <strong>{money(quote.totalMinor)}</strong>
              </div>
              {quote.fx ? (
                <>
                  <div className="summary-row">
                    <span>Recipient amount</span>
                    <strong>{money(quote.fx.recipientAmountMinor, 'AED')}</strong>
                  </div>
                  <div className="summary-row">
                    <span>Exchange rate</span>
                    <strong>
                      {quote.fx.rate.toFixed(4)} {quote.fx.quote}/{quote.fx.base}
                    </strong>
                  </div>
                  <div className="summary-row">
                    <span>Quote expires</span>
                    <strong>{new Date(quote.fx.expiresAt).toLocaleTimeString('en-GB')}</strong>
                  </div>
                </>
              ) : null}
              <div className="summary-row">
                <span>Estimated delivery</span>
                <strong>{delivery[route]}</strong>
              </div>
            </div>
          ) : (
            <p className="empty">Enter an amount to see fees, totals and FX.</p>
          )}
        </section>
      </div>
    </div>
  );
}
