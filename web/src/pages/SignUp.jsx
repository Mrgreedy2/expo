import { useState } from 'react';
import { Link } from 'react-router-dom';

import { api } from '../api.js';
import { Logo } from '../Logo.jsx';

export default function SignUp() {
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    mobileNumber: '',
    landlineNumber: '',
    homeAddress: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { confirmPassword, ...payload } = form;
      const data = await api('/auth/register', { method: 'POST', body: payload });
      setCreated(data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <Logo />
          <h1 style={{ marginTop: 22 }}>Check your email</h1>
          <p className="muted">
            We created your wallet with a zero balance.{' '}
            {created.sandboxVerification
              ? 'Verify your email to sign in. In Sandbox mode the verification link is shown here instead of being emailed.'
              : 'Check your email for the verification link, then sign in.'}
          </p>
          {created.sandboxVerification ? (
            <div className="notice" style={{ marginBottom: 18 }}>
              <div style={{ marginBottom: 8 }}>Sandbox verification link</div>
              <a className="btn btn-primary btn-block" href={created.sandboxVerification.url}>
                Verify my email
              </a>
            </div>
          ) : null}
          <Link className="btn btn-ghost btn-block" to="/signin">
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Logo />
        <h1 style={{ marginTop: 22 }}>Create account</h1>
        <p className="muted">Open a GBP wallet. New wallets start at £0.00 and AED 0.00.</p>

        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="fullName">Full name</label>
            <input
              id="fullName"
              className="input"
              value={form.fullName}
              onChange={update('fullName')}
              autoComplete="name"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={update('email')}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="mobileNumber">Mobile number</label>
            <input
              id="mobileNumber"
              className="input"
              type="tel"
              autoComplete="tel"
              placeholder="+44 7700 900123"
              value={form.mobileNumber}
              onChange={update('mobileNumber')}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="landlineNumber">Landline number (optional)</label>
            <input
              id="landlineNumber"
              className="input"
              type="tel"
              placeholder="020 7946 0018"
              value={form.landlineNumber}
              onChange={update('landlineNumber')}
            />
          </div>
          <div className="field">
            <label htmlFor="homeAddress">Home address</label>
            <textarea
              id="homeAddress"
              className="input"
              rows={2}
              autoComplete="street-address"
              placeholder="12 Marlow Street, London, E1 6TX"
              value={form.homeAddress}
              onChange={update('homeAddress')}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              className="input"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={form.password}
              onChange={update('password')}
              required
            />
            <span className="hint">At least 8 characters.</span>
          </div>
          <div className="field">
            <label htmlFor="confirmPassword">Confirm password</label>
            <input
              id="confirmPassword"
              className="input"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={form.confirmPassword}
              onChange={update('confirmPassword')}
              required
            />
          </div>

          {error ? <p className="error">{error}</p> : null}

          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="hint" style={{ marginTop: 18 }}>
          Already have a wallet? <Link to="/signin">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
