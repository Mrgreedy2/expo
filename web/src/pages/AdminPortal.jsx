import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { api, dateOnly, dateTime, money, statusClass } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Logo } from '../Logo.jsx';

const tabs = [
  'Overview',
  'Customers',
  'Wallets',
  'Add payment',
  'Approvals',
  'Transfers',
  'Cards',
  'Fees',
  'FX',
  'Audit',
];

function ReasonModal({ title, hint, confirmLabel, danger, withAmount, withDirection, onClose, onConfirm }) {
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState('credit');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onConfirm({ reason, amount, direction });
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="modal" onSubmit={submit}>
        <h3>{title}</h3>
        <p className="hint">{hint}</p>

        {withAmount ? (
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
        ) : null}

        {withDirection ? (
          <div className="field">
            <label htmlFor="direction">Direction</label>
            <select
              id="direction"
              className="input"
              value={direction}
              onChange={(event) => setDirection(event.target.value)}>
              <option value="credit">Credit wallet</option>
              <option value="debit">Debit wallet</option>
            </select>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="reason">Reason (recorded in the audit log)</label>
          <textarea
            id="reason"
            className="input"
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
          />
        </div>

        {error ? <p className="error">{error}</p> : null}

        <div className="row-actions">
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} type="submit" disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

export default function AdminPortal() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('Overview');
  const [state, setState] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [modal, setModal] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    walletId: '',
    amount: '',
    method: 'bank_transfer',
    reference: '',
  });
  const [paymentResult, setPaymentResult] = useState(null);
  const [paymentError, setPaymentError] = useState('');
  const [paymentBusy, setPaymentBusy] = useState(false);

  const load = useCallback(async (section) => {
    const paths = {
      Overview: '/admin/reports',
      Customers: '/admin/customers',
      Wallets: '/admin/wallets',
      'Add payment': '/admin/payments',
      Approvals: '/admin/approvals',
      Transfers: '/admin/transfers',
      Cards: '/admin/cards',
      Fees: '/admin/fees',
      FX: '/admin/fx',
      Audit: '/admin/audit',
    };
    try {
      if (section === 'Add payment') {
        const [payments, customerList] = await Promise.all([api('/admin/payments'), api('/admin/customers')]);
        setState((current) => ({ ...current, 'Add payment': payments, Customers: customerList }));
      } else {
        const data = await api(paths[section]);
        setState((current) => ({ ...current, [section]: data }));
      }
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }, []);

  useEffect(() => {
    load(tab);
  }, [tab, load]);

  const act = async (path, method = 'POST', body = {}) => {
    await api(path, { method, body });
    await load(tab);
    setMessage('Done.');
    setTimeout(() => setMessage(''), 2500);
  };

  const report = state.Overview;
  const customers = state.Customers?.customers ?? [];
  const wallets = state.Wallets?.wallets ?? [];
  const approvals = state.Approvals?.approvals ?? [];
  const transfers = state.Transfers?.transfers ?? [];
  const cards = state.Cards?.cards ?? [];
  const fees = state.Fees?.fees ?? [];
  const fx = state.FX?.fx;
  const audit = state.Audit?.audit ?? [];
  const payments = state['Add payment']?.payments ?? [];

  const submitPayment = async (event) => {
    event.preventDefault();
    setPaymentBusy(true);
    setPaymentError('');
    setPaymentResult(null);
    try {
      const data = await api('/admin/payments', { method: 'POST', body: paymentForm });
      setPaymentResult(data);
      setPaymentForm((current) => ({ ...current, amount: '', reference: '' }));
      await load('Add payment');
    } catch (requestError) {
      setPaymentError(requestError.message);
    } finally {
      setPaymentBusy(false);
    }
  };

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Logo />
          <div className="topbar-user">
            <span className="badge badge-ok">Owner</span>
            <span className="topbar-email">{user?.email}</span>
            <Link className="btn btn-ghost btn-sm" to="/app">
              My wallet
            </Link>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                await signOut();
                navigate('/admin/login');
              }}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="shell-body" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <main className="admin-layout">
          <div>
            <h1 style={{ fontSize: 26 }}>Owner admin</h1>
            <p className="hint">Sandbox operations. Every financial action is written to the audit log.</p>
          </div>

          <div className="admin-tabs">
            {tabs.map((item) => (
              <button
                key={item}
                type="button"
                className={tab === item ? 'active' : ''}
                onClick={() => setTab(item)}>
                {item}
              </button>
            ))}
          </div>

          {error ? <p className="error">{error}</p> : null}
          {message ? <p className="success">{message}</p> : null}

          {tab === 'Overview' ? (
            <div className="stack">
              <div className="stat-row">
                <div className="stat">
                  <span>Customers</span>
                  <strong>{report?.totals?.customers ?? '—'}</strong>
                </div>
                <div className="stat">
                  <span>Wallet total</span>
                  <strong>{report ? money(report.totals.walletTotalMinor) : '—'}</strong>
                </div>
                <div className="stat">
                  <span>Fee income</span>
                  <strong>{report ? money(report.totals.feeIncomeMinor) : '—'}</strong>
                </div>
                <div className="stat">
                  <span>Pending approvals</span>
                  <strong>{report?.totals?.pendingCount ?? '—'}</strong>
                </div>
              </div>

              <section className="card">
                <div className="card-head">
                  <h2>Reports</h2>
                  <div className="row-actions">
                    <a className="btn btn-ghost btn-sm" href="/api/admin/reports/export?format=csv">
                      Export CSV
                    </a>
                    <a className="btn btn-navy btn-sm" href="/api/admin/reports/export?format=pdf">
                      Export PDF
                    </a>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Count</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(report?.byType ?? []).map((row) => (
                        <tr key={row.type}>
                          <td>{row.type.replace(/_/g, ' ')}</td>
                          <td>{row.count}</td>
                          <td>{money(row.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : null}

          {tab === 'Customers' || tab === 'Wallets' ? (
            <section className="card">
              <div className="card-head">
                <h2>{tab}</h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => load(tab)}>
                  Refresh
                </button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Contact</th>
                      <th>Balance</th>
                      <th>Reserved</th>
                      <th>Available</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(tab === 'Customers' ? customers : wallets).map((row) => (
                      <tr key={row.walletId ?? row.id}>
                        <td>
                          <strong>{row.fullName}</strong>
                          <div className="hint">{row.email}</div>
                        </td>
                        <td>
                          <div className="hint">{row.mobileNumber ?? '—'}</div>
                          <div className="hint">{row.landlineNumber ?? 'No landline'}</div>
                          <div className="hint">{row.homeAddress ?? ''}</div>
                        </td>
                        <td>{money(row.balanceMinor)}</td>
                        <td>{money(row.reservedMinor)}</td>
                        <td>{money(row.availableMinor)}</td>
                        <td>
                          <span className={row.frozen ? 'badge badge-danger' : 'badge badge-ok'}>
                            {row.frozen ? 'frozen' : 'active'}
                          </span>
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                setPaymentResult(null);
                                setPaymentError('');
                                setPaymentForm({
                                  walletId: row.walletId ?? row.id,
                                  amount: '',
                                  method: 'bank_transfer',
                                  reference: '',
                                });
                                setTab('Add payment');
                              }}>
                              Add payment
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                setModal({
                                  kind: 'adjust',
                                  walletId: row.walletId ?? row.id,
                                  title: `Adjust ${row.fullName}`,
                                })
                              }>
                              Adjust
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                setModal({
                                  kind: 'reset',
                                  walletId: row.walletId ?? row.id,
                                  title: `Reset balance for ${row.fullName}`,
                                })
                              }>
                              Reset
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${row.frozen ? 'btn-primary' : 'btn-danger'}`}
                              onClick={() =>
                                act(`/admin/wallets/${row.walletId ?? row.id}/${row.frozen ? 'unfreeze' : 'freeze'}`, 'POST', {
                                  reason: row.frozen ? 'Unfrozen in sandbox' : 'Frozen in sandbox',
                                })
                              }>
                              {row.frozen ? 'Unfreeze' : 'Freeze'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {tab === 'Add payment' ? (
            <div className="split">
              <section className="card">
                <div className="card-head">
                  <h2>Add payment</h2>
                </div>
                <p className="hint" style={{ marginBottom: 16 }}>
                  Credit a customer wallet directly. The ledger records a balanced entry, the audit log
                  stores the reason and balances, and the customer is notified.
                </p>
                <form onSubmit={submitPayment}>
                  <div className="field">
                    <label htmlFor="walletId">Customer</label>
                    <select
                      id="walletId"
                      className="input"
                      value={paymentForm.walletId}
                      onChange={(event) => setPaymentForm({ ...paymentForm, walletId: event.target.value })}
                      required>
                      <option value="">Choose a customer</option>
                      {customers.map((customer) => (
                        <option key={customer.walletId} value={customer.walletId}>
                          {customer.fullName} · {customer.email} · {money(customer.availableMinor)} available
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="split">
                    <div className="field">
                      <label htmlFor="paymentAmount">Amount (GBP)</label>
                      <input
                        id="paymentAmount"
                        className="input"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={paymentForm.amount}
                        onChange={(event) =>
                          setPaymentForm({ ...paymentForm, amount: event.target.value.replace(/[^0-9.]/g, '') })
                        }
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="paymentMethod">Method</label>
                      <select
                        id="paymentMethod"
                        className="input"
                        value={paymentForm.method}
                        onChange={(event) => setPaymentForm({ ...paymentForm, method: event.target.value })}>
                        <option value="bank_transfer">Bank transfer</option>
                        <option value="card">Card</option>
                        <option value="cash">Cash</option>
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="paymentReference">Reference or reason</label>
                    <input
                      id="paymentReference"
                      className="input"
                      placeholder="Deposit reference"
                      value={paymentForm.reference}
                      onChange={(event) => setPaymentForm({ ...paymentForm, reference: event.target.value })}
                    />
                  </div>
                  {paymentError ? <p className="error">{paymentError}</p> : null}
                  <button className="btn btn-primary btn-block" type="submit" disabled={paymentBusy}>
                    {paymentBusy ? 'Adding payment…' : 'Add payment to wallet'}
                  </button>
                </form>
                {paymentResult ? (
                  <div className="notice" style={{ marginTop: 16 }}>
                    Payment added. Reference {paymentResult.transaction.reference}. New available balance{' '}
                    {money(paymentResult.wallet.available)}.
                  </div>
                ) : null}
              </section>

              <section className="card">
                <div className="card-head">
                  <h2>Recent owner payments</h2>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => load('Add payment')}>
                    Refresh
                  </button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Reference</th>
                        <th>Customer</th>
                        <th>Amount</th>
                        <th>Method</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="empty">
                            No owner payments yet.
                          </td>
                        </tr>
                      ) : null}
                      {payments.map((row) => (
                        <tr key={row.id}>
                          <td>{dateTime(row.created_at)}</td>
                          <td className="mono">{row.reference}</td>
                          <td>{row.email}</td>
                          <td>{money(row.amount_minor)}</td>
                          <td>{String(row.method ?? '').replace(/_/g, ' ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : null}

          {tab === 'Approvals' ? (
            <section className="card">
              <div className="card-head">
                <h2>Approvals queue</h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => load(tab)}>
                  Refresh
                </button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>Customer</th>
                      <th>Type</th>
                      <th>Amount</th>
                      <th>Fee</th>
                      <th>Total</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {approvals.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="empty">
                          Nothing waiting for approval.
                        </td>
                      </tr>
                    ) : null}
                    {approvals.map((row) => (
                      <tr key={row.id}>
                        <td className="mono">{row.reference}</td>
                        <td>
                          <strong>{row.full_name}</strong>
                          <div className="hint">{row.email}</div>
                        </td>
                        <td>{row.type.replace(/_/g, ' ')}</td>
                        <td>{money(row.amount_minor)}</td>
                        <td>{money(row.fee_minor)}</td>
                        <td>{money(row.total_minor)}</td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() =>
                                setModal({
                                  kind: 'approve',
                                  transactionId: row.id,
                                  title: `Approve ${row.reference}`,
                                })
                              }>
                              Approve
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() =>
                                setModal({
                                  kind: 'reject',
                                  transactionId: row.id,
                                  title: `Reject ${row.reference}`,
                                })
                              }>
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {tab === 'Transfers' ? (
            <section className="card">
              <div className="card-head">
                <h2>Transfers</h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => load(tab)}>
                  Refresh
                </button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Reference</th>
                      <th>Customer</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Amount</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transfers.map((row) => (
                      <tr key={row.id}>
                        <td>{dateTime(row.created_at)}</td>
                        <td className="mono">{row.reference}</td>
                        <td>{row.email}</td>
                        <td>{row.type.replace(/_/g, ' ')}</td>
                        <td>
                          <span className={statusClass(row.status)}>{row.status}</span>
                        </td>
                        <td>{money(row.amount_minor)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={row.status !== 'completed'}
                            onClick={() =>
                              setModal({
                                kind: 'reverse',
                                transactionId: row.id,
                                title: `Reverse ${row.reference}`,
                              })
                            }>
                            Reverse
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {tab === 'Cards' ? (
            <section className="card">
              <div className="card-head">
                <h2>Cards</h2>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Type</th>
                      <th>Brand</th>
                      <th>Last 4</th>
                      <th>Status</th>
                      <th>Credit limit</th>
                      <th>Outstanding</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cards.map((row) => (
                      <tr key={row.id}>
                        <td>{row.email}</td>
                        <td>{row.kind}</td>
                        <td>{row.brand}</td>
                        <td className="mono">•••• {row.last4}</td>
                        <td>
                          <span className={row.status === 'frozen' ? 'badge badge-danger' : 'badge badge-ok'}>
                            {row.status}
                          </span>
                        </td>
                        <td>{money(row.credit_limit_minor)}</td>
                        <td>{money(row.outstanding_minor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {tab === 'Fees' ? (
            <section className="card">
              <div className="card-head">
                <h2>Fee settings</h2>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Method</th>
                      <th>Destination</th>
                      <th>Mode</th>
                      <th>Fixed</th>
                      <th>Percent</th>
                      <th>Save</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fees.map((fee) => (
                      <FeeRow
                        key={fee.id}
                        fee={fee}
                        onSave={(body) => act(`/admin/fees/${fee.id}`, 'PUT', body)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {tab === 'FX' ? (
            <section className="card">
              <div className="card-head">
                <h2>FX settings</h2>
              </div>
              {fx ? (
                <div className="split">
                  <div className="summary">
                    <div className="summary-row">
                      <span>Pair</span>
                      <strong>
                        {fx.base}/{fx.quote}
                      </strong>
                    </div>
                    <div className="summary-row">
                      <span>Current rate</span>
                      <strong>{Number(fx.rate).toFixed(4)}</strong>
                    </div>
                    <div className="summary-row">
                      <span>Updated</span>
                      <strong>{dateTime(fx.updated_at)}</strong>
                    </div>
                  </div>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      const rate = event.target.rate.value;
                      act('/admin/fx', 'PUT', { rate });
                    }}>
                    <div className="field">
                      <label htmlFor="rate">New rate ({fx.quote} per {fx.base})</label>
                      <input id="rate" name="rate" className="input" inputMode="decimal" defaultValue={Number(fx.rate)} />
                    </div>
                    <button className="btn btn-primary btn-block" type="submit">
                      Update rate
                    </button>
                  </form>
                </div>
              ) : null}
            </section>
          ) : null}

          {tab === 'Audit' ? (
            <section className="card">
              <div className="card-head">
                <h2>Audit log</h2>
                <div className="row-actions">
                  <a className="btn btn-ghost btn-sm" href="/api/admin/audit/export?format=csv">
                    Export CSV
                  </a>
                  <a className="btn btn-navy btn-sm" href="/api/admin/audit/export?format=pdf">
                    Export PDF
                  </a>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Target</th>
                      <th>Reason</th>
                      <th>Balance before</th>
                      <th>Balance after</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="empty">
                          No audit entries yet.
                        </td>
                      </tr>
                    ) : null}
                    {audit.map((row) => (
                      <tr key={row.id}>
                        <td>{dateOnly(row.created_at)}</td>
                        <td>{row.actor_email ?? 'system'}</td>
                        <td className="mono">{row.action}</td>
                        <td className="mono">
                          {row.target_type}:{String(row.target_id ?? '').slice(0, 8)}
                        </td>
                        <td>{row.reason ?? '—'}</td>
                        <td>{row.balance_before == null ? '—' : money(row.balance_before)}</td>
                        <td>{row.balance_after == null ? '—' : money(row.balance_after)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </main>
      </div>

      {modal?.kind === 'adjust' ? (
        <ReasonModal
          title={modal.title}
          hint="Sandbox virtual funds. The audit log records the reason and balances."
          confirmLabel="Apply adjustment"
          withAmount
          withDirection
          onClose={() => setModal(null)}
          onConfirm={({ amount, direction, reason }) =>
            act(`/admin/wallets/${modal.walletId}/adjust`, 'POST', { amount, direction, reason })
          }
        />
      ) : null}

      {modal?.kind === 'reset' ? (
        <ReasonModal
          title={modal.title}
          hint="Resets the available balance to zero and preserves reserved funds."
          confirmLabel="Reset available balance"
          danger
          onClose={() => setModal(null)}
          onConfirm={({ reason }) => act(`/admin/wallets/${modal.walletId}/reset`, 'POST', { reason })}
        />
      ) : null}

      {modal?.kind === 'approve' ? (
        <ReasonModal
          title={modal.title}
          hint="Approving posts the ledger entries and completes the request."
          confirmLabel="Approve"
          onClose={() => setModal(null)}
          onConfirm={({ reason }) => act(`/admin/approvals/${modal.transactionId}/approve`, 'POST', { reason })}
        />
      ) : null}

      {modal?.kind === 'reject' ? (
        <ReasonModal
          title={modal.title}
          hint="Rejecting releases any hold and records the reason for the customer."
          confirmLabel="Reject request"
          danger
          onClose={() => setModal(null)}
          onConfirm={({ reason }) => act(`/admin/approvals/${modal.transactionId}/reject`, 'POST', { reason })}
        />
      ) : null}

      {modal?.kind === 'reverse' ? (
        <ReasonModal
          title={modal.title}
          hint="Creates a linked reversal transaction with opposite ledger entries."
          confirmLabel="Reverse transaction"
          danger
          onClose={() => setModal(null)}
          onConfirm={({ reason }) => act(`/admin/transactions/${modal.transactionId}/reverse`, 'POST', { reason })}
        />
      ) : null}
    </div>
  );
}

function FeeRow({ fee, onSave }) {
  const [mode, setMode] = useState(fee.mode);
  const [fixed, setFixed] = useState((Number(fee.fixed_minor) / 100).toFixed(2));
  const [percent, setPercent] = useState((Number(fee.percent_bps) / 100).toFixed(2));

  return (
    <tr>
      <td>{fee.type.replace(/_/g, ' ')}</td>
      <td>{fee.method ?? 'any'}</td>
      <td>{fee.destination ?? 'any'}</td>
      <td>
        <select className="input" value={mode} onChange={(event) => setMode(event.target.value)}>
          <option value="free">free</option>
          <option value="fixed">fixed</option>
          <option value="percentage">percentage</option>
          <option value="combined">combined</option>
        </select>
      </td>
      <td>
        <input className="input" style={{ maxWidth: 110 }} value={fixed} onChange={(event) => setFixed(event.target.value)} />
      </td>
      <td>
        <input
          className="input"
          style={{ maxWidth: 110 }}
          value={percent}
          onChange={(event) => setPercent(event.target.value)}
        />
      </td>
      <td>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => onSave({ mode, fixedAmount: fixed, percent })}>
          Save
        </button>
      </td>
    </tr>
  );
}
