import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { api, dateTime, money } from '../api.js';
import { useAuth } from '../auth.jsx';
import { BalancePanels } from '../BalancePanels.jsx';

export default function Profile() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [wallet, setWallet] = useState(null);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    api('/wallet').then(setWallet).catch(() => {});
    api('/notifications')
      .then((data) => setNotifications(data.notifications))
      .catch(() => {});
  }, []);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 26 }}>Profile</h1>
          <p>Account details and alerts for {user?.email}</p>
        </div>
        {user?.role === 'owner' ? (
          <Link className="btn btn-navy btn-sm" to="/admin">
            Owner admin portal
          </Link>
        ) : null}
      </div>

      <BalancePanels wallet={wallet} />

      <div className="split">
        <section className="card">
          <div className="card-head">
            <h2>Account</h2>
          </div>
          <div className="summary">
            <div className="summary-row">
              <span>Name</span>
              <strong>{user?.fullName}</strong>
            </div>
            <div className="summary-row">
              <span>Email</span>
              <strong>{user?.email}</strong>
            </div>
            <div className="summary-row">
              <span>Email verified</span>
              <strong>{user?.emailVerified ? 'Yes' : 'No'}</strong>
            </div>
            <div className="summary-row">
              <span>Wallet ID</span>
              <strong className="mono">{user?.wallet?.id?.slice(0, 8)}</strong>
            </div>
            <div className="summary-row">
              <span>Reserved funds</span>
              <strong>{wallet ? money(wallet.reservedMinor) : '—'}</strong>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-danger btn-block"
            style={{ marginTop: 18 }}
            onClick={async () => {
              await signOut();
              navigate('/signin');
            }}>
            Sign out
          </button>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Notifications</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                api('/notifications/read', { method: 'POST' }).then(() =>
                  setNotifications((current) => current.map((item) => ({ ...item, read: true })))
                )
              }>
              Mark all read
            </button>
          </div>
          <div className="list">
            {notifications.length === 0 ? <p className="empty">No notifications yet.</p> : null}
            {notifications.map((item) => (
              <div className="list-row" key={item.id}>
                <span className="list-badge">{item.read ? '✓' : '•'}</span>
                <div className="list-main">
                  <strong>{item.title}</strong>
                  <span>{item.body}</span>
                </div>
                <span className="hint">{dateTime(item.created_at)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
