import { useEffect, useState } from 'react';

import { api, dateTime, money, statusClass, todayIso } from '../api.js';

const types = [
  ['', 'All types'],
  ['topup', 'Top-up'],
  ['withdrawal', 'Withdrawal'],
  ['transfer_internal', 'Wallet transfer'],
  ['transfer_domestic', 'UK bank transfer'],
  ['transfer_international', 'International transfer'],
  ['card_payment', 'Card payment'],
  ['admin_credit', 'Owner credit'],
  ['admin_debit', 'Owner debit'],
];

const statuses = [
  ['', 'All statuses'],
  ['pending', 'Pending'],
  ['processing', 'Processing'],
  ['completed', 'Completed'],
  ['failed', 'Failed'],
  ['reversed', 'Reversed'],
];

export default function Activity() {
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [range, setRange] = useState({ from: todayIso(-30), to: todayIso() });

  useEffect(() => {
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    if (status) params.set('status', status);
    params.set('limit', '100');
    api(`/transactions?${params.toString()}`)
      .then((data) => {
        setRows(data.transactions);
        setError('');
      })
      .catch((requestError) => setError(requestError.message));
  }, [type, status]);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 26 }}>Activity</h1>
          <p>Every movement with its reference, status and downloadable receipt.</p>
        </div>
      </div>

      <section className="card">
        <div className="chip-row">
          <select className="input" style={{ maxWidth: 240 }} value={type} onChange={(e) => setType(e.target.value)}>
            {types.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select className="input" style={{ maxWidth: 220 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            {statuses.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {error ? <p className="error" style={{ marginTop: 12 }}>{error}</p> : null}

        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Reference</th>
                <th>Type</th>
                <th>Status</th>
                <th>Amount</th>
                <th>Fee</th>
                <th>Receipt</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty">
                    No transactions match these filters.
                  </td>
                </tr>
              ) : null}
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{dateTime(row.createdAt)}</td>
                  <td className="mono">{row.reference}</td>
                  <td>{row.type.replace(/_/g, ' ')}</td>
                  <td>
                    <span className={statusClass(row.status)}>{row.status}</span>
                  </td>
                  <td>{money(row.amountMinor)}</td>
                  <td>{money(row.feeMinor)}</td>
                  <td>
                    <div className="row-actions">
                      <a className="btn btn-ghost btn-sm" href={`/api/transactions/${row.id}/receipt.png`}>
                        PNG
                      </a>
                      <a className="btn btn-ghost btn-sm" href={`/api/transactions/${row.id}/receipt.pdf`}>
                        PDF
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Statements</h2>
        </div>
        <div className="chip-row">
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="from">From</label>
            <input
              id="from"
              className="input"
              type="date"
              value={range.from}
              onChange={(event) => setRange({ ...range, from: event.target.value })}
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="to">To</label>
            <input
              id="to"
              className="input"
              type="date"
              value={range.to}
              onChange={(event) => setRange({ ...range, to: event.target.value })}
            />
          </div>
        </div>
        <div className="row-actions" style={{ marginTop: 16 }}>
          <a
            className="btn btn-navy btn-sm"
            href={`/api/statements?from=${range.from}&to=${range.to}&format=pdf`}>
            Download PDF statement
          </a>
          <a
            className="btn btn-ghost btn-sm"
            href={`/api/statements?from=${range.from}&to=${range.to}&format=csv`}>
            Export CSV
          </a>
        </div>
        <p className="hint" style={{ marginTop: 10 }}>
          Statements are marked as Sandbox activity and only include your own records.
        </p>
      </section>
    </div>
  );
}
