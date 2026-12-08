import { NavLink, Outlet, useNavigate } from 'react-router-dom';

import { useAuth } from './auth.jsx';
import { Icon } from './icons.jsx';
import { Logo } from './Logo.jsx';

const links = [
  { to: '/app', label: 'Home', icon: 'home', end: true },
  { to: '/app/send', label: 'Send money', icon: 'send' },
  { to: '/app/add-money', label: 'Add money', icon: 'add' },
  { to: '/app/withdraw', label: 'Withdraw', icon: 'withdraw' },
  { to: '/app/cards', label: 'Cards', icon: 'card' },
  { to: '/app/activity', label: 'Activity', icon: 'activity' },
  { to: '/app/beneficiaries', label: 'Beneficiaries', icon: 'users' },
  { to: '/app/profile', label: 'Profile', icon: 'user' },
];

const mobileLinks = links.filter((link) =>
  ['/app', '/app/send', '/app/cards', '/app/activity', '/app/profile'].includes(link.to)
);

export default function AppShell() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const initials = (user?.fullName ?? '')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Logo />
          <div className="topbar-user">
            <span className="avatar">{initials || 'RB'}</span>
            <span style={{ display: 'none' }} className="desktop-name">
              {user?.fullName}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                await signOut();
                navigate('/signin');
              }}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="shell-body">
        <nav className="side-nav" aria-label="Wallet sections">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end}>
              <Icon name={link.icon} />
              {link.label}
            </NavLink>
          ))}
          {user?.role === 'owner' ? (
            <NavLink to="/admin">
              <Icon name="shield" />
              Owner admin
            </NavLink>
          ) : null}
        </nav>

        <main>
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Wallet sections">
        {mobileLinks.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.end}>
            <span className="nav-icon">
              <Icon name={link.icon} size={22} />
            </span>
            {link.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
