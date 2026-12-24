import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';

const BUCKETS = [
  { id: '0-5', label: '0–5 runs', hint: 'Tight over' },
  { id: '6-10', label: '6–10 runs', hint: 'Steady scoring' },
  { id: '11+', label: '11+ runs', hint: 'Big over' },
];

export function PredictionsPanel({ matchId, openOver, innings, cycle, leaderboardTrigger }) {
  const { user } = useAuth();
  const [predictions, setPredictions] = useState([]);
  const [serverOpenOver, setServerOpenOver] = useState(openOver);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (openOver !== undefined) setServerOpenOver(openOver);
  }, [openOver]);

  const loadPredictions = useCallback(async () => {
    setError('');
    try {
      if (user) {
        const data = await apiFetch(`/api/matches/${matchId}/predictions`);
        setPredictions(data.predictions || []);
        setServerOpenOver(data.openOver);
      } else {
        const data = await apiFetch(`/api/matches/${matchId}/predictions/open`);
        setServerOpenOver(data.openOver);
        setPredictions([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [matchId, user]);

  useEffect(() => {
    loadPredictions();
  }, [loadPredictions, openOver, innings, cycle, leaderboardTrigger]);

  const activeOver = openOver ?? serverOpenOver;
  const alreadyPredicted = predictions.find(
    (p) => p.cycle === cycle && p.innings === innings && p.over === activeOver
  );

  async function submitBucket(bucket) {
    if (!activeOver) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const data = await apiFetch(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        body: { over: activeOver, innings, cycle, bucket },
      });
      setPredictions((prev) => [data.prediction, ...prev]);
      setNotice(`Locked in ${bucket} runs for Over ${activeOver}!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card p-4 sm:p-5" aria-label="Over predictions">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="text-base font-bold">Predict Next Over</h2>
        {activeOver ? (
          <span
            className="text-xs font-bold px-2.5 py-0.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            Over {activeOver} Open
          </span>
        ) : (
          <span
            className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
            style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
          >
            Closed
          </span>
        )}
      </div>

      <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
        10 pts for exact bucket, 3 pts for neighbouring bucket. Locks right before the first ball.
      </p>

      {error && (
        <p
          role="alert"
          className="text-xs font-medium px-3 py-2 rounded-lg mb-3"
          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="text-xs font-medium px-3 py-2 rounded-lg mb-3"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          {notice}
        </p>
      )}

      {!user ? (
        <div className="p-3 rounded-lg text-xs" style={{ backgroundColor: 'var(--surface-muted)' }}>
          <Link to="/login" className="font-bold underline" style={{ color: 'var(--accent)' }}>
            Log in
          </Link>{' '}
          or{' '}
          <Link to="/signup" className="font-bold underline" style={{ color: 'var(--accent)' }}>
            sign up
          </Link>{' '}
          to submit predictions and climb the leaderboard.
        </div>
      ) : activeOver ? (
        <div className="grid grid-cols-3 gap-2">
          {BUCKETS.map((b) => {
            const isPicked = alreadyPredicted?.bucket === b.id;
            return (
              <button
                key={b.id}
                type="button"
                disabled={submitting || Boolean(alreadyPredicted)}
                onClick={() => submitBucket(b.id)}
                className="p-2.5 rounded-lg border text-center transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                style={{
                  borderColor: isPicked ? 'var(--accent)' : 'var(--border)',
                  backgroundColor: isPicked ? 'var(--accent-soft)' : 'var(--bg)',
                }}
              >
                <span className="block text-sm font-extrabold">{b.label}</span>
                <span className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {isPicked ? 'Picked' : b.hint}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
          No upcoming over is currently open for predictions.
        </p>
      )}

      {user && (
        <div className="mt-4 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
          <h3 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
            Your Cycle #{cycle} Picks
          </h3>
          {loading ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Loading picks...</p>
          ) : predictions.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              No predictions submitted yet in this cycle.
            </p>
          ) : (
            <ul className="space-y-1.5 list-none m-0 p-0 text-xs tabular-nums">
              {predictions.slice(0, 6).map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded"
                  style={{ backgroundColor: 'var(--surface-muted)' }}
                >
                  <span>
                    Inn {p.innings} • Over {p.over}: <strong>{p.bucket}</strong>
                  </span>
                  <span
                    className="font-bold"
                    style={{
                      color:
                        p.points === 10
                          ? 'var(--accent)'
                          : p.points === 3
                          ? 'var(--warning)'
                          : 'var(--text-muted)',
                    }}
                  >
                    {p.points === null ? 'Pending' : `+${p.points} pts`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
