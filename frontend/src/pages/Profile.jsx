import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import authService from '../services/authService';
import ErrorMessage from '../components/ErrorMessage';

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const [profileForm, setProfileForm] = useState({ full_name: user?.full_name || '', business_name: user?.business_name || '' });
  const [passwordForm, setPasswordForm] = useState({ current_password: '', new_password: '' });
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setError(''); setStatusMsg(''); setSaving(true);
    try {
      await authService.updateProfile(profileForm);
      await refreshUser();
      setStatusMsg('Profile details updated successfully.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    setError(''); setStatusMsg('');
    if (passwordForm.new_password.length < 8) { setError('New password must be at least 8 characters.'); return; }
    setSaving(true);
    try {
      await authService.changePassword(passwordForm);
      setPasswordForm({ current_password: '', new_password: '' });
      setStatusMsg('Password updated successfully.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Account &amp; Business Profile</h1>
        <p className="text-sm text-slate-500">Manage your organization details and credentials</p>
      </div>
      <ErrorMessage message={error} />
      {statusMsg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{statusMsg}</div>}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Workspace Information</h2>
        <form onSubmit={handleProfileSave} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Email (Read-only)</label>
              <input type="email" disabled value={user?.email || ''} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm text-slate-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Role</label>
              <input type="text" disabled value={(user?.role || 'customer').toUpperCase()} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm text-slate-500" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Full Name</label>
              <input type="text" required value={profileForm.full_name} onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Business Name</label>
              <input type="text" value={profileForm.business_name} onChange={(e) => setProfileForm({ ...profileForm, business_name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" disabled={saving} className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">Save Changes</button>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Change Password</h2>
        <form onSubmit={handlePasswordSave} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Current Password</label>
              <input type="password" required value={passwordForm.current_password} onChange={(e) => setPasswordForm({ ...passwordForm, current_password: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">New Password</label>
              <input type="password" required value={passwordForm.new_password} onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" disabled={saving} className="rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Update Password</button>
        </form>
      </div>
    </div>
  );
}