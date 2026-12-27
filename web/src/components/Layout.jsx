import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { MoonIcon, SunIcon } from './Icons.jsx';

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
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded focus:text-xs focus:font-bold"
        style={{ backgroundColor: 'var(--brand)', color: '#ffffff' }}
      >
        Skip to main content
      </a>

      {/* Classic ESPN / BBC Sport / The Athletic dark carbon top masthead */}
      <header
        className="sticky top-0 z-40 border-b"
        style={{ backgroundColor: 'var(--nav-bg)', borderColor: 'var(--nav-border)', color: 'var(--nav-text)' }}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-5 h-13 flex items-center justify-between gap-3">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2 shrink-0"
              style={{ color: 'var(--nav-text)' }}
            >
              <span
                className="w-2 h-5 rounded-xs"
                style={{ backgroundColor: 'var(--brand)' }}
                aria-hidden="true"
              />
              <span className="font-display text-2xl font-extrabold tracking-wide uppercase leading-none">
                Krikbuzz
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden sm:flex items-center h-13">
              <NavLink
                to="/"
                end
                className="h-full inline-flex items-center px-3 text-[13px] font-semibold border-b-2 transition-colors"
                style={({ isActive }) => ({
                  borderColor: isActive ? 'var(--brand)' : 'transparent',
                  color: isActive ? '#ffffff' : 'var(--nav-muted)',
                })}
              >
                Live Scores
              </NavLink>
              <NavLink
                to="/match/demo"
                className="h-full inline-flex items-center px-3 text-[13px] font-semibold border-b-2 transition-colors"
                style={({ isActive }) => ({
                  borderColor: isActive ? 'var(--brand)' : 'transparent',
                  color: isActive ? '#ffffff' : 'var(--nav-muted)',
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
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="w-8 h-8 rounded inline-flex items-center justify-center transition-colors cursor-pointer"
              style={{ color: 'var(--nav-muted)', backgroundColor: 'rgba(255,255,255,0.06)' }}
            >
              {theme === 'dark' ? <SunIcon className="w-4 h-4" /> : <MoonIcon className="w-4 h-4" />}
            </button>

            {user ? (
              <div className="flex items-center gap-2.5 pl-1">
                <span className="hidden sm:inline text-xs font-medium text-neutral-300 truncate max-w-[120px]">
                  {user.name}
                  {user.role === 'admin' && (
                    <span className="ml-1.5 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-red-600/25 text-red-300">
                      Admin
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="px-2.5 py-1 rounded text-xs font-semibold border border-neutral-700 text-neutral-200 hover:bg-neutral-800 cursor-pointer"
                >
                  Log out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/login"
                  className="px-2.5 py-1.5 rounded text-xs font-semibold text-neutral-300 hover:text-white"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="btn-brand px-3 py-1.5 rounded text-xs font-semibold"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Compact mobile navigation bar (< 640px) */}
        <nav
          aria-label="Mobile navigation"
          className="sm:hidden border-t flex"
          style={{ borderColor: 'var(--nav-border)' }}
        >
          <NavLink
            to="/"
            end
            className="flex-1 text-center py-2 text-xs font-semibold border-b-2 transition-colors"
            style={({ isActive }) => ({
              borderColor: isActive ? 'var(--brand)' : 'transparent',
              color: isActive ? '#ffffff' : 'var(--nav-muted)',
            })}
          >
            Live Scores
          </NavLink>
          <NavLink
            to="/match/demo"
            className="flex-1 text-center py-2 text-xs font-semibold border-b-2 transition-colors"
            style={({ isActive }) => ({
              borderColor: isActive ? 'var(--brand)' : 'transparent',
              color: isActive ? '#ffffff' : 'var(--nav-muted)',
            })}
          >
            Match Centre
          </NavLink>
        </nav>
      </header>

      <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-5 py-4 sm:py-6">
        {children}
      </main>

      <footer
        className="border-t py-4 text-center text-xs"
        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
      >
        Krikbuzz Live
      </footer>
    </div>
  );
}
