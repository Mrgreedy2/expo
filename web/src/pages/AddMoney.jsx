import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { api, money } from '../api.js';
import { BalancePanels } from '../BalancePanels.jsx';

const amounts = ['100.00', '250.00', '500.00', '1000.00'];

export default function AddMoney() {
  const [wallet, setWallet] = useState(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('bank_transfer');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    api('/wallet').then(setWallet).catch(() => {});
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/wallet/topup', {
        method: 'POST',
        body: { amount, method, idempotencyKey },
      });
      setResult(data.transaction);
      api('/wallet').then(setWallet).catch(() => {});
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 26 }}>Add money</h1>
          <p>Top-ups are reviewed by the owner admin before funds are credited.</p>
        </div>
      </div>

      <BalancePanels wallet={wallet} />

      <div className="split">
        <section className="card">
          {result ? (
            <div className="stack">
              <h2>Top-up requested</h2>
              <div className="summary">
                <div className="summary-row">
                  <span>Reference</span>
                  <strong className="mono">{result.reference}</strong>
                </div>
                <div className="summary-row">
                  <span>Amount</span>
                  <strong>{money(result.amountMinor)}</strong>
                </div>
                <div className="summary-row">
                  <span>Status</span>
                  <strong>{result.status}</strong>
                </div>
              </div>
              <p className="hint">
                The owner admin sees this in the approvals queue. You will be notified when it is
                approved or declined.
              </p>
              <div className="row-actions">
                <Link className="btn btn-primary" to="/app/activity">
                  Track activity
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setResult(null);
                    setAmount('');
                  }}>
                  Add another
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit}>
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
                <div className="chip-row">
                  {amounts.map((value) => (
                    <button
                      type="button"
                      key={value}
                      className={`chip ${amount === value ? 'selected' : ''}`}
                      onClick={() => setAmount(value)}>
                      £{value}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="method">Payment method</label>
                <select
                  id="method"
                  className="input"
                  value={method}
                  onChange={(event) => setMethod(event.target.value)}>
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="card">Debit card</option>
                </select>
              </div>

              {error ? <p className="error">{error}</p> : null}

              <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
                {busy ? 'Submitting…' : 'Request top-up'}
              </button>
            </form>
          )}
        </section>

        <section className="card">
          <h3>How Sandbox top-ups work</h3>
          <div className="list" style={{ marginTop: 12 }}>
            <div className="list-row">
              <span className="list-badge">1</span>
              <div className="list-main">
                <strong>You request</strong>
                <span>Nothing leaves your bank in Sandbox mode.</span>
              </div>
            </div>
            <div className="list-row">
              <span className="list-badge">2</span>
              <div className="list-main">
                <strong>Owner approves</strong>
                <span>The owner admin approves with a recorded reason.</span>
              </div>
            </div>
            <div className="list-row">
              <span className="list-badge">3</span>
              <div className="list-main">
                <strong>Ledger posts</strong>
                <span>Balanced double-entry journal credits your wallet.</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
