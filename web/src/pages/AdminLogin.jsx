import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Logo } from '../Logo.jsx';

export default function AdminLogin() {
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [step, setStep] = useState('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submitCredentials = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/login', { method: 'POST', body: { email, password } });
      if (!data.mfaRequired) {
        throw new Error('This account is not an owner admin account.');
      }
      setChallengeToken(data.challengeToken);
      setStep('mfa');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/login/mfa', {
        method: 'POST',
        body: { challengeToken, code },
      });
      setUser(data.user);
      navigate('/admin');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Logo />
        <h1 style={{ marginTop: 22 }}>Owner admin</h1>
        <p className="muted">
          Private sign-in. A one-time authentication code is required after your password.
        </p>

        {step === 'credentials' ? (
          <form onSubmit={submitCredentials}>
            <div className="field">
              <label htmlFor="email">Owner email</label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            {error ? <p className="error">{error}</p> : null}
            <button className="btn btn-navy btn-block" type="submit" disabled={busy}>
              {busy ? 'Checking…' : 'Continue'}
            </button>
          </form>
        ) : (
          <form onSubmit={submitCode}>
            <div className="field">
              <label htmlFor="code">Authentication code</label>
              <input
                id="code"
                className="input"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                autoFocus
                required
              />
              <span className="hint">6-digit code from your authenticator app.</span>
            </div>
            {error ? <p className="error">{error}</p> : null}
            <button className="btn btn-navy btn-block" type="submit" disabled={busy}>
              {busy ? 'Verifying…' : 'Verify and sign in'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              style={{ marginTop: 10 }}
              onClick={() => {
                setStep('credentials');
                setCode('');
                setError('');
              }}>
              Start again
            </button>
          </form>
        )}

        <p className="hint" style={{ marginTop: 18 }}>
          <Link to="/signin">Customer sign in</Link>
        </p>
      </div>
    </div>
  );
}
