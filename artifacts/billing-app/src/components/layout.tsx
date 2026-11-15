import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import {
  BookUser,
  Building2,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PLATFORM_LOGO, PLATFORM_NAME, PLATFORM_TAGLINE } from '@/lib/platform-brand';
import { useAuth } from '@/lib/auth';

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, logout } = useAuth();

  const navItems = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/invoices', label: 'Invoices', icon: FileText },
    { path: '/directory', label: 'Directory', icon: BookUser },
    { path: '/companies', label: 'Companies', icon: Building2 },
    ...(user?.role === 'admin'
      ? [{ path: '/admin/users', label: 'Admin Panel', icon: ShieldCheck }]
      : []),
  ];

  async function handleLogout() {
    await logout();
    setLocation('/login');
  }

  return (
    <div className="fixed inset-0 flex h-dvh overflow-hidden bg-background print:static print:inset-auto print:block print:h-auto print:overflow-visible">
      {/* ── DESKTOP SIDEBAR ── */}
      <aside className="hidden md:flex h-full w-64 overflow-y-auto bg-sidebar border-r border-sidebar-border flex-col flex-shrink-0 print:hidden">
        <div className="p-6 border-b border-sidebar-border">
          <Link href="/" className="flex items-center gap-3">
            <img src={PLATFORM_LOGO} alt={`${PLATFORM_NAME} logo`} className="h-11 w-11 shrink-0 object-contain" />
            <div>
              <h1 className="font-sans font-bold text-xl text-sidebar-foreground tracking-tight">{PLATFORM_NAME}</h1>
              <p className="text-xs text-sidebar-foreground/70 font-medium">Invoicing &amp; Billing</p>
            </div>
          </Link>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location === item.path;
            return (
              <Link
                key={item.path}
                href={item.path}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-all ${
                  isActive
                    ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                    : 'text-sidebar-foreground hover:bg-sidebar-accent'
                }`}
                data-testid={`nav-${item.label.toLowerCase()}`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-sidebar-border">
          <Link href="/invoices/new">
            <Button
              className="w-full bg-sidebar-primary hover:bg-sidebar-primary/90 text-sidebar-primary-foreground font-semibold"
              data-testid="button-new-invoice"
            >
              <Plus className="w-5 h-5 mr-2" />
              New Invoice
            </Button>
          </Link>
        </div>

        <div className="p-4 border-t border-sidebar-border">
          <div className="text-xs text-sidebar-foreground/60 space-y-1">
            <p className="font-semibold text-sidebar-foreground/80">{PLATFORM_NAME}</p>
            <p>{PLATFORM_TAGLINE}</p>
            <p>Multiple companies. One workspace.</p>
          </div>
        </div>
        <div className="p-4 border-t border-sidebar-border space-y-2">
          <p className="truncate text-xs text-sidebar-foreground/60">
            Signed in as <span className="font-semibold text-sidebar-foreground/80">{user?.username}</span>
          </p>
          <Button
            variant="ghost"
            className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent"
            onClick={handleLogout}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Sign out
          </Button>
        </div>
      </aside>

      {/* ── MOBILE HEADER ── */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 bg-sidebar border-b border-sidebar-border flex items-center justify-between px-4 h-14 shadow-md print:hidden">
        <Link href="/" className="flex items-center gap-2" onClick={() => setMenuOpen(false)}>
          <img src={PLATFORM_LOGO} alt={`${PLATFORM_NAME} logo`} className="h-8 w-8 object-contain" />
          <span className="font-sans font-bold text-sidebar-foreground tracking-tight text-lg">{PLATFORM_NAME}</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/invoices/new" onClick={() => setMenuOpen(false)}>
            <Button size="sm" className="bg-sidebar-primary text-sidebar-primary-foreground h-8 px-3">
              <Plus className="w-4 h-4 mr-1" />
              New
            </Button>
          </Link>
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="text-sidebar-foreground p-1 rounded"
            aria-label="Toggle menu"
          >
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
          <button
            onClick={handleLogout}
            className="text-sidebar-foreground p-1 rounded"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Mobile slide-down menu */}
      {menuOpen && (
        <div className="md:hidden fixed top-14 left-0 right-0 z-40 bg-sidebar border-b border-sidebar-border shadow-lg print:hidden">
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location === item.path;
              return (
                <Link
                  key={item.path}
                  href={item.path}
                  onClick={() => setMenuOpen(false)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-all ${
                    isActive
                      ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                      : 'text-sidebar-foreground hover:bg-sidebar-accent'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      )}

      {/* Backdrop for mobile menu */}
      {menuOpen && (
        <div
          className="md:hidden fixed inset-0 z-30 bg-black/30 print:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}

      {/* ── MAIN CONTENT ── */}
      <main className="flex-1 min-h-0 overflow-auto md:pt-0 pt-14 min-w-0 print:overflow-visible">
        {children}
      </main>
    </div>
  );
}
