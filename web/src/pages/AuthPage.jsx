import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function AuthPage({ mode = 'login' }) {
  const isSignup = mode === 'signup';
  const { login, signup } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isSignup) {
        await signup(name.trim(), email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
      navigate('/match/demo');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto py-8 sm:py-12">
      <div className="panel p-6" style={{ borderTop: '3px solid var(--brand)' }}>
        <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight leading-none mb-1">
          {isSignup ? 'Create Account' : 'Sign In'}
        </h1>
        <p className="text-xs mb-5" style={{ color: 'var(--text-muted)' }}>
          {isSignup
            ? 'Join to predict overs, climb the leaderboard, and chat live.'
            : 'Sign in to access your predictions and live fan chat.'}
        </p>

        {error && (
          <p
            role="alert"
            className="text-xs font-medium px-3 py-2 rounded mb-4 border"
            style={{ backgroundColor: 'var(--danger-soft)', borderColor: 'var(--brand-border)', color: 'var(--danger)' }}
          >
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignup && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-semibold mb-1.5">
                Display name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={1}
                maxLength={80}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded text-sm border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text)',
                }}
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold mb-1.5">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded text-sm border"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text)',
              }}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="auth-password" className="block text-xs font-semibold">
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="text-xs font-medium cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 rounded text-sm border"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text)',
              }}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-brand w-full py-2.5 rounded text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Please wait…' : isSignup ? 'Create account' : 'Log in'}
          </button>
        </form>

        <p className="mt-5 text-xs text-center" style={{ color: 'var(--text-muted)' }}>
          {isSignup ? (
            <>
              Already have an account?{' '}
              <Link to="/login" className="font-semibold underline" style={{ color: 'var(--text)' }}>
                Log in
              </Link>
            </>
          ) : (
            <>
              New here?{' '}
              <Link to="/signup" className="font-semibold underline" style={{ color: 'var(--text)' }}>
                Create an account
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
