import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import ErrorMessage from '../components/ErrorMessage';

function formatRegisterError(err) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => item?.msg || (typeof item === 'string' ? item : JSON.stringify(item)))
      .join(' | ');
  }
  if (!err?.response) {
    return 'Cannot reach backend server at http://127.0.0.1:8000. Make sure uvicorn is running and MongoDB is connected.';
  }
  return err?.message || 'Registration failed. Please check your details.';
}

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: '',
    business_name: '',
    address: '',
    email: '',
    role: 'owner',
    password: '',
    confirm_password: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isCustomer = form.role === 'customer';

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) { setError('Password must be at least 8 characters long.'); return; }
    if (form.password !== form.confirm_password) { setError('Passwords do not match.'); return; }

    setSubmitting(true);
    try {
      const res = await register({
        full_name: form.full_name,
        business_name: isCustomer ? null : (form.business_name || null),
        address: isCustomer ? (form.address || null) : null,
        email: form.email,
        role: form.role,
        password: form.password,
      });
      const loggedRole = res?.user?.role || form.role;
      navigate(loggedRole === 'customer' ? '/consumer' : '/dashboard');
    } catch (err) {
      setError(formatRegisterError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link to="/" className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <BarChart3 className="h-6 w-6" />
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Create your account</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isCustomer
              ? 'Discover personalized product bundles and recommendations'
              : 'Start analyzing datasets and discovering product bundles'}
          </p>
        </div>

        <ErrorMessage message={error} />

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Account Type *</label>
            <select
              name="role"
              value={form.role}
              onChange={handleChange}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            >
              <option value="owner">Business Owner (Analytics, Profit &amp; Benchmarks)</option>
              <option value="customer">Consumer (Personalized Recommendations &amp; Bundles)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Full Name *</label>
            <input
              type="text"
              name="full_name"
              required
              value={form.full_name}
              onChange={handleChange}
              placeholder={isCustomer ? 'Sanni A' : 'Jane Doe'}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            />
          </div>

          {!isCustomer ? (
            <div>
              <label className="block text-sm font-medium text-slate-700">Business / Store Name</label>
              <input
                type="text"
                name="business_name"
                value={form.business_name}
                onChange={handleChange}
                placeholder="Acme Retail Co."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-slate-700">Address</label>
              <input
                type="text"
                name="address"
                value={form.address}
                onChange={handleChange}
                placeholder="Bengaluru, Karnataka"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">
              {isCustomer ? 'Email *' : 'Work Email *'}
            </label>
            <input
              type="email"
              name="email"
              required
              value={form.email}
              onChange={handleChange}
              placeholder={isCustomer ? 'you@gmail.com' : 'jane@company.com'}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Password *</label>
            <input type="password" name="password" required value={form.password} onChange={handleChange} placeholder="Minimum 8 characters" className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Confirm Password *</label>
            <input type="password" name="confirm_password" required value={form.confirm_password} onChange={handleChange} placeholder="Re-enter password" className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none" />
          </div>
          <button type="submit" disabled={submitting} className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
