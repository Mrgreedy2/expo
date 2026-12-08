import { Navigate, Route, Routes } from 'react-router-dom';

import { useAuth } from './auth.jsx';
import AppShell from './Shell.jsx';
import Activity from './pages/Activity.jsx';
import AddMoney from './pages/AddMoney.jsx';
import AdminLogin from './pages/AdminLogin.jsx';
import AdminPortal from './pages/AdminPortal.jsx';
import Beneficiaries from './pages/Beneficiaries.jsx';
import Cards from './pages/Cards.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Forgot from './pages/Forgot.jsx';
import Landing from './pages/Landing.jsx';
import Profile from './pages/Profile.jsx';
import Reset from './pages/Reset.jsx';
import SendMoney from './pages/SendMoney.jsx';
import SignIn from './pages/SignIn.jsx';
import SignUp from './pages/SignUp.jsx';
import Verify from './pages/Verify.jsx';
import Withdraw from './pages/Withdraw.jsx';

function Loading() {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <p className="muted">Loading Revolt Bank Wallet…</p>
      </div>
    </div>
  );
}

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/signin" replace />;
  return children;
}

function RequireOwner({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (user.role !== 'owner') {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1>Owner access only</h1>
          <p className="muted">This portal is limited to the owner admin account.</p>
          <a className="btn btn-ghost btn-block" href="/app">
            Back to my wallet
          </a>
        </div>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/signin" element={<SignIn />} />
      <Route path="/signup" element={<SignUp />} />
      <Route path="/verify" element={<Verify />} />
      <Route path="/forgot" element={<Forgot />} />
      <Route path="/reset" element={<Reset />} />

      <Route
        path="/app"
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }>
        <Route index element={<Dashboard />} />
        <Route path="send" element={<SendMoney />} />
        <Route path="add-money" element={<AddMoney />} />
        <Route path="withdraw" element={<Withdraw />} />
        <Route path="cards" element={<Cards />} />
        <Route path="activity" element={<Activity />} />
        <Route path="beneficiaries" element={<Beneficiaries />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route path="/admin/login" element={<AdminLogin />} />
      <Route
        path="/admin"
        element={
          <RequireOwner>
            <AdminPortal />
          </RequireOwner>
        }
      />

      <Route
        path="*"
        element={
          <div className="auth-page">
            <div className="auth-card">
              <h1>Page not found</h1>
              <p className="muted">The page you asked for does not exist.</p>
              <a className="btn btn-primary btn-block" href="/">
                Go to Revolt Bank Wallet
              </a>
            </div>
          </div>
        }
      />
    </Routes>
  );
}
