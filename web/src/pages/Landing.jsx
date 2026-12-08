import { Link } from 'react-router-dom';

import { Logo } from '../Logo.jsx';

const features = [
  {
    title: 'GBP base, AED clarity',
    body: 'Your available balance stays in GBP. The AED panel converts the same balance with the live rate and update time.',
  },
  {
    title: 'Double-entry ledger',
    body: 'Every movement posts balanced journal entries in minor units, with holds for reserved funds and linked reversals.',
  },
  {
    title: 'Sandbox by design',
    body: 'Top-ups, withdrawals and transfers run through an owner approval queue. Nothing leaves the sandbox until providers are live.',
  },
];

export default function Landing() {
  return (
    <div className="landing">
      <header className="landing-nav">
        <Logo light />
        <div className="row-actions">
          <Link className="btn btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.24)' }} to="/signin">
            Sign in
          </Link>
          <Link className="btn btn-primary btn-sm" to="/signup">
            Create account
          </Link>
        </div>
      </header>

      <section className="landing-hero">
        <div>
          <h1>One wallet for pounds, dirhams and everything between.</h1>
          <p className="lede">
            Revolt Bank Wallet keeps your money in a GBP wallet, shows the AED equivalent, and moves
            funds between customers, UK banks and international beneficiaries — all in Sandbox mode.
          </p>
          <div className="landing-cta">
            <Link className="btn btn-primary" to="/signup">
              Open a wallet
            </Link>
            <Link className="btn btn-ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.24)' }} to="/signin">
              Sign in
            </Link>
          </div>
        </div>

        <div className="landing-grid">
          {features.map((feature) => (
            <div className="landing-feature" key={feature.title}>
              <h3>{feature.title}</h3>
              <p>{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="landing-foot">
        Revolt Bank Wallet · Sandbox environment ·{' '}
        <Link to="/admin/login" style={{ color: '#9fd9c4' }}>
          Owner admin sign in
        </Link>
      </footer>
    </div>
  );
}
