import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { api } from '../api.js';
import { Logo } from '../Logo.jsx';

export default function Verify() {
  const [params] = useSearchParams();
  const [state, setState] = useState({ status: 'working', message: 'Verifying your email…' });

  useEffect(() => {
    const token = params.get('token');
    if (!token) {
      setState({ status: 'error', message: 'This verification link is missing its token.' });
      return;
    }
    api('/auth/verify-email', { method: 'POST', body: { token } })
      .then((data) => setState({ status: 'done', message: data.message }))
      .catch((error) => setState({ status: 'error', message: error.message }));
  }, [params]);

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Logo />
        <h1 style={{ marginTop: 22 }}>Email verification</h1>
        <p className={state.status === 'error' ? 'error' : state.status === 'done' ? 'success' : 'muted'}>
          {state.message}
        </p>
        <Link className="btn btn-primary btn-block" to="/signin" style={{ marginTop: 20 }}>
          Go to sign in
        </Link>
      </div>
    </div>
  );
}
