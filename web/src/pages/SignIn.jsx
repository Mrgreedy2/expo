import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Logo } from '../Logo.jsx';

export default function SignIn() {
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/login', { method: 'POST', body: { email, password } });
      if (data.mfaRequired) {
        navigate('/admin/login');
        return;
      }
      setUser(data.user);
      navigate('/app');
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
        <h1 style={{ marginTop: 22 }}>Sign in</h1>
        <p className="muted">Use the email and password you registered with.</p>

        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="email"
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

          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="hint" style={{ marginTop: 18 }}>
          <Link to="/forgot">Forgot your password?</Link> · <Link to="/signup">Create an account</Link>
        </p>
        <p className="hint" style={{ marginTop: 12 }}>
          Sandbox demo customer: <strong>demo@revoltwallet.test</strong> / <strong>DemoPass123!</strong>
        </p>
        <p className="hint" style={{ marginTop: 12 }}>
          Owner admin portal: <Link to="/admin/login">Sign in as owner</Link>
        </p>
      </div>
    </div>
  );
}
