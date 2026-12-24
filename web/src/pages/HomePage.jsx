import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
    const timer = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Live Cricket Matches</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            Real-time ball-by-ball updates, over predictions, fan chat, and grounded match Q&amp;A.
          </p>
        </div>
        <Link
          to="/match/demo"
          className="px-4 py-2 rounded-lg text-sm font-bold text-white"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          Open Match Centre
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true">
          {[1, 2].map((i) => (
            <div key={i} className="card p-5 h-36" style={{ backgroundColor: 'var(--surface-muted)' }} />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="card p-5">
          <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
            Failed to load matches: {error}
          </p>
        </div>
      ) : matches.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            No live matches available right now.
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
                className="card p-5 block transition-transform hover:-translate-y-0.5"
                style={{ color: 'var(--text)' }}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase" style={{ color: 'var(--danger)' }}>
                    <span className="live-dot" aria-hidden="true" />
                    {m.status}
                  </span>
                  <span
                    className="text-xs font-semibold px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
                  >
                    Cycle #{m.cycle}
                  </span>
                </div>

                <h2 className="text-lg font-extrabold mb-3">
                  {m.teams[0]} vs {m.teams[1]}
                </h2>

                <div className="space-y-1.5 text-sm tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{m.teams[0]}</span>
                    <span className="font-bold">
                      {sb.innings1.runs}/{sb.innings1.wickets}{' '}
                      <span className="font-normal text-xs" style={{ color: 'var(--text-muted)' }}>
                        ({sb.innings1.overs})
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{m.teams[1]}</span>
                    <span className="font-bold">
                      {sb.innings === 2 || sb.innings2.legalBalls > 0
                        ? `${sb.innings2.runs}/${sb.innings2.wickets} (${sb.innings2.overs})`
                        : 'Yet to bat'}
                    </span>
                  </div>
                </div>

                <p className="mt-3 pt-3 border-t text-xs font-medium" style={{ borderColor: 'var(--border)', color: 'var(--accent)' }}>
                  {sb.result
                    ? sb.result
                    : sb.innings === 2 && sb.target
                    ? `${sb.battingTeam} need ${sb.runsNeeded} runs from ${sb.ballsRemaining} balls`
                    : `CRR ${sb.runRate.toFixed(2)} • Tap to follow live →`}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
