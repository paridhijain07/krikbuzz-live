import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';
import { CheckCircleIcon, TargetIcon } from './Icons.jsx';

const BUCKETS = [
  { id: '0-5', label: '0–5', sub: 'Tight over', accent: '#38bdf8' },
  { id: '6-10', label: '6–10', sub: 'Par over', accent: '#6366f1' },
  { id: '11+', label: '11+', sub: 'Big over', accent: '#c084fc' },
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
      setNotice(`Locked ${bucket} runs for Over ${activeOver}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="kb-card overflow-hidden" aria-label="Over predictions">
      <div
        className="px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <span
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <TargetIcon className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold tracking-tight leading-none">Predict Next Over</h2>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              +10 exact • +3 neighbouring bucket
            </p>
          </div>
        </div>

        {activeOver ? (
          <span
            className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            Over {activeOver} Open
          </span>
        ) : (
          <span
            className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
            style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
          >
            Closed
          </span>
        )}
      </div>

      <div className="p-4 sm:p-5">
        {error && (
          <p
            role="alert"
            className="text-xs font-semibold px-3 py-2 rounded-xl mb-3"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="text-xs font-semibold px-3 py-2 rounded-xl mb-3 flex items-center gap-1.5"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{notice}</span>
          </p>
        )}

        {!user ? (
          <div
            className="p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3"
            style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
          >
            <span style={{ color: 'var(--text-secondary)' }}>
              Sign in to predict runs in Over {activeOver ?? 'next'} and score points.
            </span>
            <Link
              to="/login"
              className="px-3 py-1.5 rounded-lg font-bold text-white shrink-0"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              Log in
            </Link>
          </div>
        ) : activeOver ? (
          <div className="grid grid-cols-3 gap-2.5">
            {BUCKETS.map((b) => {
              const isPicked = alreadyPredicted?.bucket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  disabled={submitting || Boolean(alreadyPredicted)}
                  onClick={() => submitBucket(b.id)}
                  className="p-3 rounded-xl border text-center transition-all cursor-pointer disabled:cursor-not-allowed"
                  style={{
                    borderColor: isPicked ? 'var(--accent)' : 'var(--border)',
                    backgroundColor: isPicked ? 'var(--accent-soft)' : 'var(--surface-elevated)',
                    opacity: alreadyPredicted && !isPicked ? 0.5 : 1,
                    boxShadow: isPicked ? '0 0 0 1px var(--accent)' : 'none',
                  }}
                >
                  <span
                    className="block text-base font-extrabold font-mono-num"
                    style={{ color: isPicked ? 'var(--accent)' : 'var(--text)' }}
                  >
                    {b.label}
                  </span>
                  <span className="block text-[11px] font-medium mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {isPicked ? 'Locked in' : b.sub}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs py-2 text-center" style={{ color: 'var(--text-muted)' }}>
            Waiting for the next innings or cycle to open predictions.
          </p>
        )}

        {user && (
          <div className="mt-4 pt-3.5 border-t" style={{ borderColor: 'var(--border)' }}>
            <h3
              className="text-[11px] font-bold uppercase tracking-wider mb-2"
              style={{ color: 'var(--text-muted)' }}
            >
              Your Cycle #{cycle} Picks
            </h3>
            {loading ? (
              <div className="h-8 rounded-lg animate-pulse" style={{ backgroundColor: 'var(--surface-muted)' }} />
            ) : predictions.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                No picks yet in this cycle. Tap a range above before Over {activeOver} begins!
              </p>
            ) : (
              <ul className="space-y-1.5 list-none m-0 p-0 text-xs tabular-nums">
                {predictions.slice(0, 5).map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl"
                    style={{ backgroundColor: 'var(--surface-elevated)' }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Inn {p.innings} • Ov {p.over}:{' '}
                      <strong className="font-mono-num" style={{ color: 'var(--text)' }}>
                        {p.bucket}
                      </strong>
                    </span>
                    <span
                      className="font-extrabold font-mono-num px-2 py-0.5 rounded-md text-[11px]"
                      style={{
                        backgroundColor:
                          p.points === 10
                            ? 'var(--accent-soft)'
                            : p.points === 3
                            ? 'var(--warning-soft)'
                            : 'var(--surface-muted)',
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
      </div>
    </section>
  );
}
