import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart3, Eye, EyeOff, CheckCircle2, Sparkles, ShoppingBag, Briefcase } from 'lucide-react';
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
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isCustomer = form.role === 'customer';

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!form.full_name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!form.email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (form.password !== form.confirm_password) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await register({
        full_name: form.full_name.trim(),
        business_name: isCustomer ? null : (form.business_name.trim() || null),
        address: isCustomer ? (form.address.trim() || null) : null,
        email: form.email.trim(),
        role: form.role,
        password: form.password,
      });
      setSuccessMsg('Account created successfully. Redirecting...');
      const loggedRole = res?.user?.role || form.role;
      navigate(loggedRole === 'customer' ? '/consumer' : '/dashboard');
    } catch (err) {
      setError(formatRegisterError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card-grid">
        <aside className="auth-brand-panel" aria-label="Workspace overview">
          <div>
            <span className="auth-brand-badge">
              <Sparkles className="h-3.5 w-3.5" />
              Product Bundle Propensity Modeler
            </span>
            <h2 className="auth-brand-title">
              {isCustomer ? 'Personalized Bundle Discovery' : 'Business Intelligence & Propensity'}
            </h2>
            <p className="auth-brand-copy">
              {isCustomer
                ? 'Explore tailored product recommendations, co-purchased items, and purchase history summaries.'
                : 'Upload transaction datasets, uncover high-lift product bundles, and track revenue and inventory.'}
            </p>
          </div>

          <ul className="auth-feature-list">
            <li className="auth-feature-item">
              {isCustomer ? (
                <ShoppingBag className="h-4 w-4 shrink-0 text-indigo-300" />
              ) : (
                <Briefcase className="h-4 w-4 shrink-0 text-indigo-300" />
              )}
              <span>
                {isCustomer
                  ? 'Customer account flow without business/owner fields'
                  : 'Company owner account flow with analytics & ML tools'}
              </span>
            </li>
          </ul>
        </aside>

        <section className="auth-form-panel">
          <div className="auth-header">
            <Link to="/" className="auth-logo-link">
              <span className="auth-logo-icon">
                <BarChart3 className="h-5 w-5" />
              </span>
              <span>Product Bundle Propensity Modeler</span>
            </Link>
          </div>

          <div>
            <h1 className="auth-heading">Create your account</h1>
            <p className="auth-subheading">
              {isCustomer
                ? 'Discover personalized product bundles and recommendations'
                : 'Start analyzing datasets and discovering product bundles'}
            </p>
          </div>

          <div className="mt-4 space-y-2.5">
            <ErrorMessage message={error} />
            {successMsg && (
              <div className="auth-status-success" role="status">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            <div>
              <label htmlFor="register-role" className="auth-label">
                Account Type *
              </label>
              <select
                id="register-role"
                name="role"
                value={form.role}
                onChange={handleChange}
                className="auth-select"
              >
                <option value="owner">Business Owner (Analytics, Profit &amp; Benchmarks)</option>
                <option value="customer">Consumer (Personalized Recommendations &amp; Bundles)</option>
              </select>
            </div>

            <div>
              <label htmlFor="register-full-name" className="auth-label">
                Full Name *
              </label>
              <input
                id="register-full-name"
                type="text"
                name="full_name"
                required
                value={form.full_name}
                onChange={handleChange}
                placeholder={isCustomer ? 'Customer Full Name' : 'Jane Doe'}
                className="auth-input"
              />
            </div>

            {!isCustomer ? (
              <div>
                <label htmlFor="register-business-name" className="auth-label">
                  Business / Store Name
                </label>
                <input
                  id="register-business-name"
                  type="text"
                  name="business_name"
                  value={form.business_name}
                  onChange={handleChange}
                  placeholder="Acme Retail Co."
                  className="auth-input"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="register-address" className="auth-label">
                  Address
                </label>
                <input
                  id="register-address"
                  type="text"
                  name="address"
                  value={form.address}
                  onChange={handleChange}
                  placeholder="City, State"
                  className="auth-input"
                />
              </div>
            )}

            <div>
              <label htmlFor="register-email" className="auth-label">
                {isCustomer ? 'Email *' : 'Work Email *'}
              </label>
              <input
                id="register-email"
                type="email"
                name="email"
                required
                value={form.email}
                onChange={handleChange}
                placeholder={isCustomer ? 'you@example.com' : 'jane@company.com'}
                className="auth-input"
              />
            </div>

            <div>
              <label htmlFor="register-password" className="auth-label">
                Password *
              </label>
              <div className="auth-password-wrap">
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Minimum 8 characters"
                  className="auth-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="auth-eye-btn"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="register-confirm-password" className="auth-label">
                Confirm Password *
              </label>
              <div className="auth-password-wrap">
                <input
                  id="register-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  name="confirm_password"
                  required
                  value={form.confirm_password}
                  onChange={handleChange}
                  placeholder="Re-enter password"
                  className="auth-input"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="auth-eye-btn"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="auth-submit-btn"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <p className="auth-footer-text">
            Already have an account?{' '}
            <Link to="/login" className="auth-link">
              Sign in
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
