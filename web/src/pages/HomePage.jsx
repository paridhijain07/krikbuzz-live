import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TeamCrest } from '../components/Icons.jsx';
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
    <div className="space-y-5">
      <div
        className="pb-4 border-b flex flex-wrap items-end justify-between gap-3"
        style={{ borderColor: 'var(--border)' }}
      >
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight leading-none">
            Live Cricket Scores
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            Ball-by-ball commentary, over predictions, fan chat, and live match stats.
          </p>
        </div>
        <Link to="/match/demo" className="btn-brand px-4 py-2 rounded text-xs font-bold uppercase tracking-wider">
          Open Match Centre →
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse" aria-busy="true">
          {[1, 2].map((i) => (
            <div key={i} className="panel p-5 h-40" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="panel p-5">
          <p className="text-sm font-medium" style={{ color: 'var(--danger)' }}>
            Failed to load matches: {error}
          </p>
        </div>
      ) : matches.length === 0 ? (
        <div className="panel p-8 text-center">
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            No live matches right now.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {matches.map((m) => {
            const sb = m.scoreboard;
            return (
              <Link
                key={m.id}
                to={`/match/${m.id}`}
                className="panel overflow-hidden block transition-colors hover:border-neutral-400"
                style={{ color: 'var(--text)', borderTop: '3px solid var(--brand)' }}
              >
                <div
                  className="px-4 py-2 border-b flex items-center justify-between text-[11px] font-semibold"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
                >
                  <span className="inline-flex items-center gap-1.5 uppercase tracking-wider font-bold" style={{ color: 'var(--brand)' }}>
                    <span className="live-pulse" aria-hidden="true" />
                    {m.status}
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    T20 · Cycle {m.cycle}
                  </span>
                </div>

                <div className="p-4 space-y-2.5 tabular-nums">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamCrest name={m.teams[0]} size="sm" />
                      <span className="font-bold text-base truncate">{m.teams[0]}</span>
                    </div>
                    <div>
                      <span className="font-display text-2xl font-bold">
                        {sb.innings1.runs}/{sb.innings1.wickets}
                      </span>
                      <span className="text-xs ml-1.5" style={{ color: 'var(--text-muted)' }}>
                        ({sb.innings1.overs})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamCrest name={m.teams[1]} size="sm" />
                      <span className="font-bold text-base truncate">{m.teams[1]}</span>
                    </div>
                    <div>
                      {sb.innings === 2 || sb.innings2.legalBalls > 0 ? (
                        <>
                          <span className="font-display text-2xl font-bold">
                            {sb.innings2.runs}/{sb.innings2.wickets}
                          </span>
                          <span className="text-xs ml-1.5" style={{ color: 'var(--text-muted)' }}>
                            ({sb.innings2.overs})
                          </span>
                        </>
                      ) : (
                        <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                          Yet to bat
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="px-4 py-2.5 border-t flex items-center justify-between text-xs"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
                >
                  <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    {sb.result
                      ? sb.result
                      : sb.innings === 2 && sb.target
                      ? `${sb.battingTeam} need ${sb.runsNeeded} off ${sb.ballsRemaining} balls`
                      : `CRR ${sb.runRate.toFixed(2)} · Innings ${sb.innings}`}
                  </span>
                  <span className="font-bold" style={{ color: 'var(--brand)' }}>
                    Full Coverage →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
