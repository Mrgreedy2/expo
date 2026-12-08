import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { api } from '../api.js';
import { Logo } from '../Logo.jsx';

export default function Reset() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [state, setState] = useState({ status: 'form', message: '' });

  const submit = async (event) => {
    event.preventDefault();
    try {
      const data = await api('/auth/reset-password', { method: 'POST', body: { token, password } });
      setState({ status: 'done', message: data.message });
    } catch (error) {
      setState({ status: 'error', message: error.message });
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Logo />
        <h1 style={{ marginTop: 22 }}>Choose a new password</h1>

        {state.status === 'done' ? (
          <>
            <p className="success">{state.message}</p>
            <Link className="btn btn-primary btn-block" to="/signin" style={{ marginTop: 18 }}>
              Sign in
            </Link>
          </>
        ) : (
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="password">New password</label>
              <input
                id="password"
                className="input"
                type="password"
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            {state.status === 'error' ? <p className="error">{state.message}</p> : null}
            <button className="btn btn-primary btn-block" type="submit" disabled={!token}>
              Update password
            </button>
            {!token ? <p className="error">This link is missing its reset token.</p> : null}
          </form>
        )}
      </div>
    </div>
  );
}
