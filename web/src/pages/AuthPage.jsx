import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CricketLogoIcon } from '../components/Icons.jsx';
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
    <div className="max-w-md mx-auto py-8 sm:py-12">
      <div className="kb-card p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <span
            className="w-12 h-12 rounded-2xl inline-flex items-center justify-center text-white shadow-md mb-3"
            style={{ background: 'linear-gradient(135deg, #10b981 0%, #047857 100%)' }}
          >
            <CricketLogoIcon className="w-6 h-6" />
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight">
            {isSignup ? 'Join Krikbuzz Live' : 'Welcome back'}
          </h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            {isSignup
              ? 'Predict every over, top the leaderboard, and join live fan chat.'
              : 'Sign in to continue tracking your predictions and chatting live.'}
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs font-semibold px-3.5 py-2.5 rounded-xl mb-4"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignup && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Display name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={1}
                maxLength={80}
                autoComplete="name"
                placeholder="e.g., Rohit Fan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="auth-password" className="block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="text-[11px] font-semibold cursor-pointer"
                style={{ color: 'var(--accent)' }}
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
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl text-sm font-extrabold text-white shadow-sm cursor-pointer disabled:opacity-60 transition-opacity hover:opacity-95"
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            }}
          >
            {submitting ? 'Please wait...' : isSignup ? 'Create fan account' : 'Log in'}
          </button>
        </form>

        <p className="mt-5 text-xs text-center" style={{ color: 'var(--text-muted)' }}>
          {isSignup ? (
            <>
              Already have an account?{' '}
              <Link to="/login" className="font-bold underline" style={{ color: 'var(--accent)' }}>
                Log in
              </Link>
            </>
          ) : (
            <>
              New to Krikbuzz?{' '}
              <Link to="/signup" className="font-bold underline" style={{ color: 'var(--accent)' }}>
                Create an account
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
