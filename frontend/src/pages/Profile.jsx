import React, { useState } from 'react';
import { UserCircle, Lock } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import authService from '../services/authService';
import ErrorMessage from '../components/ErrorMessage';

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    business_name: user?.business_name || '',
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setSaving(true);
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
    setError('');
    setStatusMsg('');
    if (passwordForm.new_password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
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
    <main className="bp-page-shell mx-auto max-w-3xl">
      <header className="bp-hero-banner">
        <span className="bp-badge-accent">
          <UserCircle className="h-3.5 w-3.5" /> Account Settings
        </span>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
          Account &amp; Business Profile
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your workspace identity and account security credentials
        </p>
      </header>

      <ErrorMessage message={error} />
      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-800">
          {statusMsg}
        </div>
      )}

      <section className="bp-panel">
        <h2 className="text-base font-bold text-slate-900">Workspace Information</h2>
        <form onSubmit={handleProfileSave} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="auth-label">Email (Read-only)</label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="auth-input cursor-not-allowed bg-slate-100 text-slate-500"
              />
            </div>
            <div>
              <label className="auth-label">Account Role</label>
              <input
                type="text"
                disabled
                value={(user?.role || 'customer').toUpperCase()}
                className="auth-input cursor-not-allowed bg-slate-100 text-slate-500"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-full-name" className="auth-label">
                Full Name
              </label>
              <input
                id="profile-full-name"
                type="text"
                required
                value={profileForm.full_name}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, full_name: e.target.value })
                }
                className="auth-input"
              />
            </div>
            <div>
              <label htmlFor="profile-business-name" className="auth-label">
                Business Name
              </label>
              <input
                id="profile-business-name"
                type="text"
                value={profileForm.business_name}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, business_name: e.target.value })
                }
                className="auth-input"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="bp-btn-primary disabled:opacity-50"
          >
            Save Changes
          </button>
        </form>
      </section>

      <section className="bp-panel">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-indigo-700" />
          <h2 className="text-base font-bold text-slate-900">Change Password</h2>
        </div>
        <form onSubmit={handlePasswordSave} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="current-password" className="auth-label">
                Current Password
              </label>
              <input
                id="current-password"
                type="password"
                required
                value={passwordForm.current_password}
                onChange={(e) =>
                  setPasswordForm({ ...passwordForm, current_password: e.target.value })
                }
                className="auth-input"
              />
            </div>
            <div>
              <label htmlFor="new-password" className="auth-label">
                New Password
              </label>
              <input
                id="new-password"
                type="password"
                required
                value={passwordForm.new_password}
                onChange={(e) =>
                  setPasswordForm({ ...passwordForm, new_password: e.target.value })
                }
                className="auth-input"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="bp-btn-secondary disabled:opacity-50"
          >
            Update Password
          </button>
        </form>
      </section>
    </main>
  );
}
