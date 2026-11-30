import React from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { Shield, Users, Activity, ArrowLeft } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

const adminNav = [
  { to: '/admin', label: 'Overview', icon: Activity, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: Shield },
];

export default function AdminLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
          <div className="p-4">
            <div className="mb-3 flex items-center gap-2 px-3 text-xs font-bold tracking-wider text-amber-700 uppercase">
              <Shield className="h-4 w-4" /> Admin Console
            </div>
            <nav className="flex flex-col gap-1">
              {adminNav.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-amber-50 text-amber-800'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-6 border-t border-slate-100 pt-4">
              <NavLink
                to="/dashboard"
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Workspace
              </NavLink>
            </div>
          </div>
        </aside>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
      <Footer />
    </div>
  );
}