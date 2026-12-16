import React, { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import adminService from '../../services/adminService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.getUsers();
      setUsers(Array.isArray(data) ? data : data?.users || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load user directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleToggle = async (u) => {
    try {
      await adminService.toggleUserStatus(u.id || u._id, !u.is_active);
      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to update user status.');
    }
  };

  if (loading) return <LoadingSpinner message="Loading user accounts..." />;

  const filtered = users.filter((u) =>
    `${u.full_name || ''} ${u.email || ''} ${u.business_name || ''}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner">
        <span className="bp-badge-accent">
          <Users className="h-3.5 w-3.5" /> {users.length} Registered Accounts
        </span>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
          User Management
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage tenant accounts, roles, and access status
        </p>
      </header>

      <ErrorMessage message={error} />

      <div className="bp-panel">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, or store..."
            className="auth-input max-w-sm"
          />
          <span className="text-xs font-medium text-slate-500">
            Showing {filtered.length} of {users.length} users
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => (
                <tr key={u.id || u._id || u.email} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{u.full_name}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {u.business_name || '-'}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold uppercase text-slate-700">
                      {u.role || 'customer'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        u.is_active !== false
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {u.is_active !== false ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggle(u)}
                      className="bp-btn-secondary px-3 py-1 text-xs"
                    >
                      {u.is_active !== false ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No user accounts matched your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
