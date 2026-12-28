import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function Navbar({ currentPath, onNavigate }: NavbarProps) {
  const { user, unreadNotifications, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const navLinks: Array<{ label: string; path: string }> = [
    { label: 'Medicines', path: '/' },
    { label: 'Pharmacy Map', path: '/map' },
  ];

  if (user?.role === 'CUSTOMER') {
    navLinks.push({ label: 'Reservations', path: '/reservations' });
    navLinks.push({
      label: unreadNotifications > 0 ? `Alerts (${unreadNotifications})` : 'Notifications',
      path: '/notifications',
    });
    navLinks.push({ label: 'Profile', path: '/profile' });
  } else if (user?.role === 'PHARMACY_MANAGER') {
    navLinks.push({ label: 'Pharmacy Desk', path: '/pharmacist' });
    navLinks.push({
      label: unreadNotifications > 0 ? `Alerts (${unreadNotifications})` : 'Notifications',
      path: '/notifications',
    });
  } else if (user?.role === 'ADMIN') {
    navLinks.push({ label: 'Admin Console', path: '/admin' });
    navLinks.push({
      label: unreadNotifications > 0 ? `Alerts (${unreadNotifications})` : 'Notifications',
      path: '/notifications',
    });
  }

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleLink('/')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-teal-700 transition-colors cursor-pointer"
        >
          PharmaFind Lebanon
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600" aria-label="Primary">
          {navLinks.map((link) => {
            const active =
              link.path === '/' ? currentPath === '/' : currentPath.startsWith(link.path);
            return (
              <button
                key={link.path}
                type="button"
                onClick={() => handleLink(link.path)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'text-teal-700 border-teal-700 font-semibold'
                    : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={async () => {
                handleLink('/');
                await logout();
              }}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleLink('/login')}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>

        <button
          type="button"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden p-2 text-slate-700 rounded-lg hover:bg-slate-100"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2">
          {navLinks.map((link) => (
            <button
              key={link.path}
              type="button"
              onClick={() => handleLink(link.path)}
              className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg"
            >
              {link.label}
            </button>
          ))}
          <div className="pt-2 border-t border-slate-100">
            {user ? (
              <button
                type="button"
                onClick={async () => {
                  handleLink('/');
                  await logout();
                }}
                className="w-full px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg"
              >
                Sign Out ({user.fullName})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleLink('/login')}
                className="w-full px-4 py-2.5 text-sm font-medium text-white bg-teal-700 rounded-lg"
              >
                Sign In / Register
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
