import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Upload, History, Sparkles, GitBranch, DollarSign, CalendarRange, TrendingUp, Warehouse, AlertTriangle, UserCircle } from 'lucide-react';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/datasets/upload', label: 'Upload Dataset', icon: Upload },
  { to: '/datasets/history', label: 'Dataset & Job History', icon: History },
  { to: '/recommendations/bundles', label: 'Bundle Recommendations', icon: Sparkles },
  { to: '/recommendations/rules', label: 'Association Rules', icon: GitBranch },
  { to: '/analytics/revenue', label: 'Revenue Analytics', icon: DollarSign },
  { to: '/analytics/seasonal', label: 'Seasonal Analysis', icon: CalendarRange },
  { to: '/analytics/demand', label: 'Demand Analysis', icon: TrendingUp },
  { to: '/inventory', label: 'Inventory', icon: Warehouse },
  { to: '/inventory/reorder', label: 'Reorder Management', icon: AlertTriangle },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

export default function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
      <nav className="flex flex-col gap-1 p-4">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
            <Icon className="h-4 w-4 shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}