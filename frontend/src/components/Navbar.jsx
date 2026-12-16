import React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, LogOut, User, Shield } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const role = String(user?.role || '').trim().toLowerCase();
  const homePath = !isAuthenticated
    ? '/'
    : role === 'admin'
      ? '/admin'
      : role === 'customer'
        ? '/consumer'
        : '/dashboard';

  return (
    <header className="sticky top-0 z-30 border-b border-purple-400/15 bg-[#09060d]/95 backdrop-blur-md">
      <div className="flex h-16 w-full items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to={homePath} className="group flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 to-purple-400 text-white shadow-md shadow-purple-950/70 transition group-hover:brightness-110">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-bold tracking-tight text-purple-50 sm:text-lg">
              BundlePropensity
            </span>
            <span className="hidden rounded-md border border-purple-400/25 bg-purple-500/15 px-2 py-0.5 text-[11px] font-semibold text-purple-200 md:inline">
              Analytics &amp; Bundles
            </span>
          </div>
        </Link>
        <div className="flex items-center gap-2.5">
          {isAuthenticated ? (
            <>
              {isAdmin && (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  <Shield className="h-3.5 w-3.5" /> Admin
                </Link>
              )}
              <Link
                to="/profile"
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/15 bg-[#15101e] px-3 py-1.5 text-sm font-medium text-purple-100 transition hover:border-purple-400/35 hover:bg-[#1e152c]"
              >
                <User className="h-4 w-4 text-purple-300" />
                <span className="hidden sm:inline">{user?.full_name || user?.email}</span>
              </Link>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/15 bg-[#15101e] px-3 py-1.5 text-sm font-medium text-purple-100 transition hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-purple-200 transition hover:bg-purple-950/60 hover:text-white"
              >
                Log in
              </Link>
              <Link to="/register" className="bp-btn-primary">
                Get Started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
