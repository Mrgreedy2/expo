import { useState } from 'react';
import { Link } from 'react-router-dom';

import { api } from '../api.js';
import { Logo } from '../Logo.jsx';

export default function Forgot() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      setResult(await api('/auth/forgot-password', { method: 'POST', body: { email } }));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Logo />
        <h1 style={{ marginTop: 22 }}>Reset password</h1>
        <p className="muted">We will create a reset link for the email on your account.</p>

        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              className="input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          {error ? <p className="error">{error}</p> : null}
          <button className="btn btn-primary btn-block" type="submit">
            Send reset link
          </button>
        </form>

        {result ? (
          <div className="notice" style={{ marginTop: 18 }}>
            {result.message}
            {result.sandboxReset ? (
              <div style={{ marginTop: 10 }}>
                <a className="btn btn-navy btn-block" href={result.sandboxReset.url}>
                  Open reset link
                </a>
              </div>
            ) : null}
          </div>
        ) : null}

        <p className="hint" style={{ marginTop: 18 }}>
          <Link to="/signin">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
