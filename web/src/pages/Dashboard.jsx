import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { api, money, signedMoney, statusClass } from '../api.js';
import { useAuth } from '../auth.jsx';
import { BalancePanels } from '../BalancePanels.jsx';
import { Icon } from '../icons.jsx';

const quickActions = [
  { to: '/app/send', label: 'Send money', icon: 'send' },
  { to: '/app/add-money', label: 'Add money', icon: 'add' },
  { to: '/app/withdraw', label: 'Withdraw', icon: 'withdraw' },
  { to: '/app/cards', label: 'Cards', icon: 'card' },
];

export default function Dashboard() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api('/wallet'), api('/transactions?limit=6')])
      .then(([walletData, transactionData]) => {
        if (!active) return;
        setWallet(walletData);
        setTransactions(transactionData.transactions);
      })
      .catch((requestError) => active && setError(requestError.message));
    return () => {
      active = false;
    };
  }, []);

  const firstName = (user?.fullName ?? '').split(' ')[0];

  return (
    <div className="stack">
      <div className="page-head dashboard-head">
        <div>
          <span className="eyebrow">Overview</span>
          <h1 className="display">Balance dashboard</h1>
          <p dir="rtl" style={{ textAlign: 'left' }}>
            مرحبًا بعودتك، {firstName}. محفظتك تعمل في الوضع التجريبي، وكل الأموال محاكاة.
          </p>
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <BalancePanels wallet={wallet} />

      <div className="quick-grid">
        {quickActions.map((action) => (
          <Link className="quick-action" key={action.to} to={action.to}>
            <span className="dot">
              <Icon name={action.icon} size={18} />
            </span>
            {action.label}
          </Link>
        ))}
      </div>

      <div className="stat-row">
        <div className="stat">
          <span>Reserved funds</span>
          <strong>{wallet ? money(wallet.reservedMinor) : '—'}</strong>
        </div>
        <div className="stat">
          <span>Pending transactions</span>
          <strong>{wallet ? wallet.pending.count : '—'}</strong>
        </div>
        <div className="stat">
          <span>Wallet status</span>
          <strong>{wallet ? (wallet.frozen ? 'Frozen' : 'Active') : '—'}</strong>
        </div>
        <div className="stat">
          <span>Base currency</span>
          <strong>GBP</strong>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h2 className="display-sm">Recent activity</h2>
          <Link to="/app/activity">View all</Link>
        </div>

        <div className="list">
          {transactions.length === 0 ? (
            <div className="empty-state">
              <span className="empty-mark">
                <Icon name="activity" size={20} />
              </span>
              <strong>No transactions yet</strong>
              <span>Send money or add funds and your activity will appear here.</span>
            </div>
          ) : null}
          {transactions.map((transaction) => (
            <div className="list-row" key={transaction.id}>
              <span className={`list-badge ${transaction.direction === 'in' ? '' : 'out'}`}>
                {(transaction.recipient?.label ?? transaction.type).slice(0, 1).toUpperCase()}
              </span>
              <div className="list-main">
                <strong>{transaction.recipient?.label ?? transaction.type.replace(/_/g, ' ')}</strong>
                <span>
                  {transaction.type.replace(/_/g, ' ')} · {transaction.reference}
                </span>
              </div>
              <div>
                <div className={`list-amount ${transaction.direction === 'in' ? 'positive' : ''}`}>
                  {signedMoney(transaction.direction === 'in' ? transaction.amountMinor : -transaction.totalMinor)}
                </div>
                <div style={{ textAlign: 'right', marginTop: 4 }}>
                  <span className={statusClass(transaction.status)}>{transaction.status}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
