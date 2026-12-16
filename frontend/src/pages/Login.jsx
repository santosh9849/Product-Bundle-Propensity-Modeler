import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { BarChart3, Eye, EyeOff, CheckCircle2, Sparkles, ShieldCheck, Layers } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import ErrorMessage from '../components/ErrorMessage';

function resolveRoleHome(authUser) {
  const role = String(authUser?.role || '').trim().toLowerCase();
  if (role === 'admin') return '/admin';
  if (role === 'customer') return '/consumer';
  return '/dashboard';
}

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const requestedPath = location.state?.from?.pathname;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await login({ email: trimmedEmail, password });
      if (rememberMe) {
        localStorage.setItem('remembered_email', trimmedEmail);
      } else {
        localStorage.removeItem('remembered_email');
      }
      setSuccessMsg('Signed in successfully. Redirecting to your workspace...');
      const loggedInUser = res?.user || JSON.parse(localStorage.getItem('user') || 'null');
      const roleHome = resolveRoleHome(loggedInUser);
      const target =
        requestedPath && requestedPath !== '/dashboard' ? requestedPath : roleHome;
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card-grid">
        <aside className="auth-brand-panel" aria-label="Platform highlights">
          <div>
            <span className="auth-brand-badge">
              <Sparkles className="h-3.5 w-3.5" />
              Retail Intelligence &amp; Propensity
            </span>
            <h2 className="auth-brand-title">Product Bundle Propensity Modeler</h2>
            <p className="auth-brand-copy">
              Turn raw transaction history into high-lift product bundles, revenue &amp; profit
              analytics, and personalized shopper recommendations.
            </p>
          </div>

          <ul className="auth-feature-list">
            <li className="auth-feature-item">
              <Layers className="h-4 w-4 shrink-0 text-indigo-300" />
              <span>Association rule mining &amp; multi-algorithm benchmarking</span>
            </li>
            <li className="auth-feature-item">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>Dedicated Company Owner and Customer workspaces</span>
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
            <h1 className="auth-heading">Sign in to your account</h1>
            <p className="auth-subheading">
              Access your business analytics or personalized shopping recommendations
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
              <label htmlFor="login-email" className="auth-label">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="auth-input"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="auth-label">
                Password
              </label>
              <div className="auth-password-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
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

            <div className="auth-row-between">
              <label className="auth-checkbox-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="auth-checkbox"
                />
                <span>Remember email</span>
              </label>
              <span className="auth-helper-note">Role-based redirect active</span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="auth-submit-btn"
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>

          <p className="auth-footer-text">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="auth-link">
              Create one
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
