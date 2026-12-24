import {
  HeartPulse,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useAuth, useLogout } from '../../features/auth/use-auth';
import { cn } from '../../lib/cn';
import { Button } from '../ui/Button';
import { Logo } from '../ui/Logo';
import { ThemeToggle } from './ThemeToggle';

interface NavItem {
  to: string;
  label: string;
  Icon: typeof LayoutDashboard;
  end?: boolean;
}

const NAV: Record<'admin' | 'customer', NavItem[]> = {
  admin: [
    { to: '/admin', label: 'Tổng quan', Icon: LayoutDashboard, end: true },
    { to: '/admin/users', label: 'Khách hàng', Icon: Users },
    { to: '/admin/first-aid', label: 'Sơ cứu', Icon: HeartPulse },
  ],
  customer: [{ to: '/profile', label: 'Hồ sơ của tôi', Icon: UserRound }],
};

export function AppShell({ area }: { area: 'admin' | 'customer' }) {
  const { user } = useAuth();
  const logout = useLogout();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const home = area === 'admin' ? '/admin' : '/profile';
  const { pathname } = useLocation();

  // Escape closes the mobile menu and returns focus to the button that opened it.
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const navLinks = NAV[area].map(({ to, label, Icon, end }) => (
    <NavLink
      key={to}
      to={to}
      end={end}
      onClick={() => setMenuOpen(false)}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold transition-colors',
          isActive
            ? 'bg-primary text-primary-fg'
            : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
        )
      }
    >
      <Icon aria-hidden="true" className="size-4" />
      {label}
    </NavLink>
  ));

  const accountActions = (
    <>
      <Link
        to="/change-password"
        className="flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-fg-muted hover:bg-surface-muted hover:text-fg"
      >
        <KeyRound aria-hidden="true" className="size-4" />
        Đổi mật khẩu
      </Link>
      <Button variant="ghost" size="sm" loading={logout.isPending} onClick={() => logout.mutate()}>
        <LogOut aria-hidden="true" className="size-4" />
        Đăng xuất
      </Button>
    </>
  );

  return (
    <div className="min-h-dvh overflow-x-clip">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-surface focus:px-4 focus:py-2"
      >
        Bỏ qua điều hướng
      </a>
      <header className="on-brand sticky top-0 z-40 bg-brand print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <Link to={home} aria-label="Anmove — trang chủ" className="rounded-lg py-1.5">
            <Logo size="sm" tone="white" />
          </Link>
          <nav aria-label="Điều hướng chính" className="hidden flex-1 items-center gap-1 md:flex">
            {navLinks}
          </nav>
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <span className="max-w-48 truncate text-sm text-fg-muted" title={user?.displayName}>
              {user?.displayName}
            </span>
            <ThemeToggle />
            {accountActions}
          </div>
          <button
            ref={menuButtonRef}
            type="button"
            className="ml-auto flex size-11 items-center justify-center rounded-full border-2 border-border text-fg hover:bg-surface-muted md:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
        {menuOpen && (
          <div
            id="mobile-menu"
            className="animate-pop-in space-y-3 border-t border-border px-4 py-3 md:hidden"
          >
            <p className="truncate text-sm text-fg-muted">{user?.displayName}</p>
            <nav aria-label="Điều hướng chính" className="flex flex-col gap-1">
              {navLinks}
            </nav>
            <div className="flex flex-col items-start gap-1">{accountActions}</div>
            <ThemeToggle />
          </div>
        )}
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        {/* Keyed by path so each page plays the enter animation when it opens. */}
        <div key={pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
