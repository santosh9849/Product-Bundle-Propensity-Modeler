import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingBag,
  Cpu,
  FolderKanban,
  Sparkles,
  DollarSign,
  TrendingUp,
  CalendarRange,
  Warehouse,
  UserCircle,
  Shield,
  History,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

const ownerSections = [
  {
    title: 'Main',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/agent', label: 'AI Agent', icon: Sparkles },
      { to: '/analytics/revenue', label: 'Revenue Analytics', icon: DollarSign },
      { to: '/analytics/demand', label: 'Profit & Demand', icon: TrendingUp },
      { to: '/recommendations/bundles', label: 'Bundle Analysis', icon: Sparkles },
      { to: '/inventory', label: 'Inventory Analysis', icon: Warehouse },
      { to: '/analytics/seasonal', label: 'Seasonal Analysis', icon: CalendarRange },
      { to: '/algorithms/comparison', label: 'Algorithm Compare', icon: Cpu },
    ],
  },
  {
    title: 'Account & Data',
    items: [
      { to: '/datasets/upload', label: 'Dataset Management', icon: FolderKanban },
      { to: '/consumer', label: 'Consumer Preview', icon: ShoppingBag },
      { to: '/profile', label: 'Account Settings', icon: UserCircle },
    ],
  },
];

const consumerSections = [
  {
    title: 'Main',
    items: [
      { to: '/consumer', label: 'Recommendations', icon: ShoppingBag },
      { to: '/profile', label: 'Account Settings', icon: UserCircle },
    ],
  },
];

const adminSections = [
  {
    title: 'Administration',
    items: [
      { to: '/admin', label: 'Admin Overview', icon: Shield },
      { to: '/admin/users', label: 'Manage Users', icon: UserCircle },
      { to: '/admin/audit-logs', label: 'Audit Logs', icon: History },
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/agent', label: 'AI Agent', icon: Sparkles },
      { to: '/algorithms/comparison', label: 'Algorithm Compare', icon: Cpu },
      { to: '/profile', label: 'Account Settings', icon: UserCircle },
    ],
  },
];

export default function Sidebar() {
  const { user } = useAuth();
  const role = String(user?.role || 'owner').trim().toLowerCase();

  const sections =
    role === 'admin'
      ? adminSections
      : role === 'customer'
        ? consumerSections
        : ownerSections;

  return (
    <aside className="hidden w-64 shrink-0 border-r border-purple-400/15 bg-[#09060d] lg:block">
      <div className="border-b border-purple-400/15 px-4 py-3.5">
        <span className="bp-badge-accent capitalize">
          {role === 'customer'
            ? 'Customer Workspace'
            : role === 'admin'
              ? 'Admin Workspace'
              : 'Company Owner Workspace'}
        </span>
      </div>
      <nav className="flex flex-col gap-5 p-4" aria-label="Primary navigation">
        {sections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-purple-300/50">
              {section.title}
            </div>
            <div className="flex flex-col gap-0.5">
              {section.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                      isActive
                        ? 'bg-gradient-to-r from-purple-700/80 to-purple-500/70 font-semibold text-white shadow-md shadow-purple-950/60'
                        : 'text-slate-400 hover:bg-purple-950/50 hover:text-purple-100'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
