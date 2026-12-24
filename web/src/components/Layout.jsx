import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

export function Layout({ children }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:font-semibold"
        style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
      >
        Skip to main content
      </a>

      <header
        className="sticky top-0 z-40 border-b backdrop-blur-md"
        style={{ backgroundColor: 'color-mix(in srgb, var(--surface) 92%, transparent)', borderColor: 'var(--border)' }}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2 font-extrabold text-base sm:text-lg tracking-tight shrink-0"
              style={{ color: 'var(--text)' }}
            >
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-sm font-black"
                style={{ backgroundColor: 'var(--accent)' }}
                aria-hidden="true"
              >
                K
              </span>
              <span>Krikbuzz</span>
              <span
                className="text-[10px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                Live
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden sm:flex items-center gap-1 ml-2">
              <NavLink
                to="/"
                end
                className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
                style={({ isActive }) => ({
                  backgroundColor: isActive ? 'var(--surface-muted)' : 'transparent',
                  color: isActive ? 'var(--text)' : 'var(--text-muted)',
                })}
              >
                Matches
              </NavLink>
              <NavLink
                to="/match/demo"
                className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
                style={({ isActive }) => ({
                  backgroundColor: isActive ? 'var(--surface-muted)' : 'transparent',
                  color: isActive ? 'var(--text)' : 'var(--text-muted)',
                })}
              >
                Match Centre
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <span
                  className="hidden sm:inline text-xs font-medium truncate max-w-[120px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {user.name}
                  {user.role === 'admin' ? ' (Admin)' : ''}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'transparent',
                    color: 'var(--text)',
                  }}
                >
                  Log out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/login"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border"
                  style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
        {children}
      </main>

      <footer
        className="border-t py-4 text-center text-xs"
        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
      >
        Krikbuzz Live • Real-time T20 Match Centre
      </footer>
    </div>
  );
}
