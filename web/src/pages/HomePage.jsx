import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BoltIcon, TeamCrest } from '../components/Icons.jsx';
import { apiFetch } from '../services/api.js';

export function HomePage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = () =>
      apiFetch('/api/matches')
        .then((data) => {
          if (active) {
            setMatches(data.matches || []);
            setError('');
          }
        })
        .catch((err) => {
          if (active) setError(err.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });

    load();
    const timer = setInterval(load, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Broadcast Banner */}
      <section className="kb-hero p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-2 max-w-xl">
          <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300">
            <BoltIcon className="w-3.5 h-3.5" />
            Real-Time WebSocket Broadcast
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
            Every ball. Zero lag.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Follow live T20 action ball-by-ball, lock in over predictions before the bowler runs in,
            chat live with fans, and query database-verified match stats.
          </p>
        </div>
        <Link
          to="/match/demo"
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-extrabold text-white shadow-lg shrink-0 transition-transform hover:-translate-y-0.5"
          style={{
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
          }}
        >
          Open Match Centre →
        </Link>
      </section>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-extrabold tracking-tight">Live Matches</h2>
        <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
          Auto-refreshing every 4s
        </span>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse" aria-busy="true">
          {[1, 2].map((i) => (
            <div key={i} className="kb-card p-6 h-44" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="kb-card p-5">
          <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
            Failed to load matches: {error}
          </p>
        </div>
      ) : matches.length === 0 ? (
        <div className="kb-card p-10 text-center">
          <p className="text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>
            No live matches right now.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {matches.map((m) => {
            const sb = m.scoreboard;
            const inn1Active = sb.innings === 1;
            return (
              <Link
                key={m.id}
                to={`/match/${m.id}`}
                className="kb-card p-5 block transition-all hover:-translate-y-0.5"
                style={{ color: 'var(--text)' }}
              >
                <div className="flex items-center justify-between gap-2 mb-4">
                  <span
                    className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                  >
                    <span className="live-dot" aria-hidden="true" />
                    {m.status}
                  </span>
                  <span
                    className="text-[11px] font-bold font-mono-num px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
                  >
                    T20 • Cycle #{m.cycle}
                  </span>
                </div>

                <div className="space-y-3 tabular-nums">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamCrest name={m.teams[0]} size="sm" active={inn1Active} />
                      <span className="font-extrabold text-base truncate">{m.teams[0]}</span>
                    </div>
                    <div className="text-right font-mono-num">
                      <span className="text-lg font-extrabold">
                        {sb.innings1.runs}/{sb.innings1.wickets}
                      </span>
                      <span className="text-xs ml-1.5" style={{ color: 'var(--text-muted)' }}>
                        ({sb.innings1.overs})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamCrest name={m.teams[1]} size="sm" active={!inn1Active} />
                      <span className="font-extrabold text-base truncate">{m.teams[1]}</span>
                    </div>
                    <div className="text-right font-mono-num">
                      {sb.innings === 2 || sb.innings2.legalBalls > 0 ? (
                        <>
                          <span className="text-lg font-extrabold">
                            {sb.innings2.runs}/{sb.innings2.wickets}
                          </span>
                          <span className="text-xs ml-1.5" style={{ color: 'var(--text-muted)' }}>
                            ({sb.innings2.overs})
                          </span>
                        </>
                      ) : (
                        <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                          Yet to bat
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="mt-4 pt-3.5 border-t flex items-center justify-between gap-2 text-xs font-bold"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span style={{ color: 'var(--accent)' }}>
                    {sb.result
                      ? sb.result
                      : sb.innings === 2 && sb.target
                      ? `${sb.battingTeam} need ${sb.runsNeeded} off ${sb.ballsRemaining} balls`
                      : `CRR ${sb.runRate.toFixed(2)} • Innings ${sb.innings}`}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>Match Centre →</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
