import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingBag,
  Cpu,
  Upload,
  History,
  Sparkles,
  GitBranch,
  DollarSign,
  CalendarRange,
  TrendingUp,
  Warehouse,
  AlertTriangle,
  UserCircle,
  Shield,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

const ownerNavItems = [
  { to: '/dashboard', label: 'Owner Dashboard', icon: LayoutDashboard },
  { to: '/analytics/revenue', label: 'Revenue & Profit', icon: DollarSign },
  { to: '/algorithms/comparison', label: 'Algorithm Comparison', icon: Cpu },
  { to: '/datasets/upload', label: 'Upload Dataset', icon: Upload },
  { to: '/datasets/history', label: 'Dataset & Job History', icon: History },
  { to: '/recommendations/bundles', label: 'Bundle Recommendations', icon: Sparkles },
  { to: '/recommendations/rules', label: 'Association Rules', icon: GitBranch },
  { to: '/analytics/seasonal', label: 'Seasonal Analysis', icon: CalendarRange },
  { to: '/analytics/demand', label: 'Demand Analysis', icon: TrendingUp },
  { to: '/inventory', label: 'Inventory', icon: Warehouse },
  { to: '/inventory/reorder', label: 'Reorder Management', icon: AlertTriangle },
  { to: '/consumer', label: 'Consumer Preview', icon: ShoppingBag },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

const consumerNavItems = [
  { to: '/consumer', label: 'Consumer Dashboard', icon: ShoppingBag },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

const adminNavItems = [
  { to: '/admin', label: 'Admin Overview', icon: Shield },
  { to: '/admin/users', label: 'Manage Users', icon: UserCircle },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: History },
  { to: '/dashboard', label: 'Workspace View', icon: LayoutDashboard },
  { to: '/algorithms/comparison', label: 'Algorithm Comparison', icon: Cpu },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

export default function Sidebar() {
  const { user } = useAuth();
  const role = String(user?.role || 'owner').trim().toLowerCase();

  const items =
    role === 'admin'
      ? adminNavItems
      : role === 'customer'
        ? consumerNavItems
        : ownerNavItems;

  return (
    <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
      <div className="border-b border-slate-100 px-4 py-3">
        <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-indigo-700">
          {role === 'customer' ? 'Consumer Mode' : role === 'admin' ? 'Admin Mode' : 'Business Owner Mode'}
        </span>
      </div>
      <nav className="flex flex-col gap-1 p-4">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
