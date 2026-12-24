import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';

const BUCKETS = [
  { id: '0-5', label: '0–5', hint: 'runs' },
  { id: '6-10', label: '6–10', hint: 'runs' },
  { id: '11+', label: '11+', hint: 'runs' },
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
      setNotice(`Locked ${bucket} runs for over ${activeOver}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel overflow-hidden" aria-label="Over predictions">
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text)' }}>
          Over Predictor
        </h2>
        <span
          className="text-[11px] font-bold uppercase tracking-wider"
          style={{ color: activeOver ? 'var(--brand)' : 'var(--text-muted)' }}
        >
          {activeOver ? `Over ${activeOver} Open` : 'Locked'}
        </span>
      </div>

      <div className="p-4">
        <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
          Predict total runs in the next over. 10 pts exact, 3 pts neighbouring bucket.
        </p>

        {error && (
          <p
            role="alert"
            className="text-xs font-medium px-3 py-2 rounded mb-3 border"
            style={{ backgroundColor: 'var(--danger-soft)', borderColor: 'var(--brand-border)', color: 'var(--danger)' }}
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="text-xs font-medium px-3 py-2 rounded mb-3 border"
            style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border-strong)', color: 'var(--text)' }}
          >
            {notice}
          </p>
        )}

        {!user ? (
          <div
            className="p-3 rounded border text-xs flex items-center justify-between gap-3"
            style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}
          >
            <span style={{ color: 'var(--text-secondary)' }}>Log in to submit over picks.</span>
            <Link to="/login" className="btn-ink px-3 py-1.5 rounded text-xs font-semibold shrink-0">
              Log in
            </Link>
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
                  className="py-2.5 px-2 rounded border text-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                  style={{
                    borderColor: isPicked ? 'var(--ink)' : 'var(--border-strong)',
                    backgroundColor: isPicked ? 'var(--ink)' : 'var(--surface)',
                    color: isPicked ? 'var(--ink-text)' : 'var(--text)',
                    opacity: alreadyPredicted && !isPicked ? 0.45 : 1,
                  }}
                >
                  <span className="block font-display text-xl font-bold leading-none">{b.label}</span>
                  <span className="block text-[11px] mt-0.5 opacity-75">
                    {isPicked ? 'Picked' : b.hint}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs py-1" style={{ color: 'var(--text-muted)' }}>
            No upcoming over open right now.
          </p>
        )}

        {user && (
          <div className="mt-4 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
            <h3 className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
              Your picks · Cycle {cycle}
            </h3>
            {loading ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Loading…</p>
            ) : predictions.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>No picks submitted yet.</p>
            ) : (
              <ul className="divide-y list-none m-0 p-0 text-xs tabular-nums" style={{ borderColor: 'var(--border)' }}>
                {predictions.slice(0, 5).map((p) => (
                  <li key={p.id} className="py-1.5 flex items-center justify-between">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Inn {p.innings}, Ov {p.over} · <strong style={{ color: 'var(--text)' }}>{p.bucket}</strong>
                    </span>
                    <span
                      className="font-bold"
                      style={{
                        color: p.points === 10 ? 'var(--brand)' : p.points === 3 ? 'var(--six)' : 'var(--text-muted)',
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
