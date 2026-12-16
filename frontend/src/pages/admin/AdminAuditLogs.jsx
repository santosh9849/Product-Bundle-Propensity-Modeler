import React, { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import adminService from '../../services/adminService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';

export default function AdminAuditLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    adminService
      .getAuditLogs()
      .then((data) => setLogs(Array.isArray(data) ? data : data?.logs || []))
      .catch((err) =>
        setError(err.response?.data?.detail || 'Failed to load audit logs.')
      )
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner message="Loading audit logs..." />;

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner">
        <span className="bp-badge-accent">
          <FileText className="h-3.5 w-3.5" /> {logs.length} Events
        </span>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
          Security &amp; Activity Audit Logs
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Chronological trail of authentication, dataset uploads, and admin actions
        </p>
      </header>

      <ErrorMessage message={error} />

      <div className="bp-panel overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((log, idx) => (
              <tr key={log.id || log._id || idx} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 text-xs text-slate-500">
                  {log.timestamp || log.created_at
                    ? new Date(log.timestamp || log.created_at).toLocaleString()
                    : '-'}
                </td>
                <td className="px-4 py-3 font-medium text-slate-900">
                  {log.action || log.event}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {log.user_email || log.actor_id || 'System'}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {log.details || log.description || '-'}
                </td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                  No audit events recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
