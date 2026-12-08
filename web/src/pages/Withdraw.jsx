import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { api, money } from '../api.js';
import { BalancePanels } from '../BalancePanels.jsx';

export default function Withdraw() {
  const [wallet, setWallet] = useState(null);
  const [amount, setAmount] = useState('');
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
      const data = await api('/wallet/withdraw', { method: 'POST', body: { amount, idempotencyKey } });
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
          <h1 style={{ fontSize: 26 }}>Withdraw</h1>
          <p>Requested funds are reserved immediately and released if the request is declined.</p>
        </div>
      </div>

      <BalancePanels wallet={wallet} />

      <div className="split">
        <section className="card">
          {result ? (
            <div className="stack">
              <h2>Withdrawal requested</h2>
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
                  <span>Fee</span>
                  <strong>{money(result.feeMinor)}</strong>
                </div>
                <div className="summary-row summary-total">
                  <span>Reserved total</span>
                  <strong>{money(result.totalMinor)}</strong>
                </div>
              </div>
              <Link className="btn btn-primary btn-block" to="/app/activity">
                Track activity
              </Link>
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
                <span className="hint">
                  Available now: {wallet ? money(wallet.availableMinor) : '—'}. The configured
                  withdrawal fee is added to the reserved amount.
                </span>
              </div>

              {error ? <p className="error">{error}</p> : null}

              <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
                {busy ? 'Requesting…' : 'Request withdrawal'}
              </button>
            </form>
          )}
        </section>

        <section className="card">
          <h3>Reserved funds</h3>
          <p className="hint" style={{ marginTop: 8 }}>
            A pending withdrawal places a hold on the amount plus fee. The hold is captured when the
            owner approves and released when the request is declined, so available balance always
            reflects committed funds.
          </p>
        </section>
      </div>
    </div>
  );
}
