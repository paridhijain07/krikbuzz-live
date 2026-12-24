import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { CricketLogoIcon, MoonIcon, SunIcon } from './Icons.jsx';

export function Layout({ children }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:font-bold focus:shadow-lg"
        style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
      >
        Skip to main content
      </a>

      <header
        className="sticky top-0 z-40 border-b backdrop-blur-xl"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 84%, transparent)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-15 flex items-center justify-between gap-2">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2.5 font-extrabold text-base sm:text-lg tracking-tight shrink-0"
              style={{ color: 'var(--text)' }}
            >
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-sm"
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
                }}
              >
                <CricketLogoIcon className="w-4.5 h-4.5" />
              </span>
              <span className="tracking-tight">Krikbuzz</span>
              <span
                className="inline-flex items-center gap-1 text-[10px] uppercase tracking-widest font-extrabold px-2 py-0.5 rounded-full"
                style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />
                Live
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-1 ml-2">
              <NavLink
                to="/"
                end
                className="px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors"
                style={({ isActive }) => ({
                  backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                  color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                })}
              >
                Matches
              </NavLink>
              <NavLink
                to="/match/demo"
                className="px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors"
                style={({ isActive }) => ({
                  backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                  color: isActive ? 'var(--accent)' : 'var(--text-muted)',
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
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="w-9 h-9 rounded-xl inline-flex items-center justify-center border transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                borderColor: 'var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              {theme === 'dark' ? <SunIcon className="w-4 h-4" /> : <MoonIcon className="w-4 h-4" />}
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <div
                  className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <span
                    className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-extrabold text-white"
                    style={{ backgroundColor: 'var(--accent)' }}
                    aria-hidden="true"
                  >
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="text-xs font-semibold truncate max-w-[110px]">
                    {user.name}
                  </span>
                  {user.role === 'admin' && (
                    <span
                      className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      Admin
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'transparent',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Log out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/login"
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--surface-elevated)',
                    color: 'var(--text)',
                  }}
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95"
                  style={{
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  }}
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
        {children}
      </main>

      <footer
        className="border-t py-4 text-center text-xs"
        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
      >
        Krikbuzz Live • Real-Time T20 Broadcast &amp; Fan Arena
      </footer>
    </div>
  );
}
