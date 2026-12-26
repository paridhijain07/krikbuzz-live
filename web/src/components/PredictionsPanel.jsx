import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';

const BUCKETS = [
  { id: '0-5', label: '0–5', hint: 'Tight' },
  { id: '6-10', label: '6–10', hint: 'Steady' },
  { id: '11+', label: '11+', hint: 'Big over' },
];

function evaluateLivePickStatus(bucket, runs) {
  if (bucket === '0-5') {
    if (runs <= 5) return { text: 'IN THE ZONE (+10)', color: 'var(--four)' };
    if (runs <= 10) return { text: 'CLOSE (+3)', color: 'var(--six)' };
    return { text: 'OUTSIDE RANGE (0)', color: 'var(--wicket)' };
  }
  if (bucket === '6-10') {
    if (runs < 6) return { text: `NEEDS ${6 - runs}+ RUNS`, color: 'var(--text-muted)' };
    if (runs <= 10) return { text: 'IN THE ZONE (+10)', color: 'var(--four)' };
    return { text: 'OVER LIMIT · CLOSE (+3)', color: 'var(--six)' };
  }
  if (runs >= 11) return { text: 'LOCKED +10 PTS!', color: 'var(--four)' };
  if (runs >= 6) return { text: `NEEDS ${11 - runs}+ FOR 10`, color: 'var(--six)' };
  return { text: `NEEDS ${11 - runs}+ RUNS`, color: 'var(--text-muted)' };
}

export function PredictionsPanel({
  matchId,
  openOver,
  innings,
  cycle,
  leaderboardTrigger,
  currentOverStats = null,
  onPredictionsChange = null,
}) {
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
        const list = data.predictions || [];
        setPredictions(list);
        setServerOpenOver(data.openOver);
        onPredictionsChange?.(list);
      } else {
        const data = await apiFetch(`/api/matches/${matchId}/predictions/open`);
        setServerOpenOver(data.openOver);
        setPredictions([]);
        onPredictionsChange?.([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [matchId, user, onPredictionsChange]);

  useEffect(() => {
    loadPredictions();
  }, [loadPredictions, openOver, innings, cycle, leaderboardTrigger]);

  const activeOver = openOver ?? serverOpenOver;
  const alreadyPredicted = predictions.find(
    (p) => p.cycle === cycle && p.innings === innings && p.over === activeOver
  );

  // Check if user has a live pick on the over CURRENTLY being bowled!
  const liveTrackedPick =
    currentOverStats &&
    predictions.find(
      (p) =>
        p.cycle === cycle &&
        p.innings === innings &&
        p.over === currentOverStats.over &&
        p.points === null
    );

  const livePickStatus = liveTrackedPick
    ? evaluateLivePickStatus(liveTrackedPick.bucket, currentOverStats.runs)
    : null;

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
      setPredictions((prev) => {
        const next = [data.prediction, ...prev];
        onPredictionsChange?.(next);
        return next;
      });
      setNotice(`Locked ${bucket} runs for Over ${activeOver}!`);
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
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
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

      {/* Live Pick Tracker Banner for the over CURRENTLY in progress */}
      {liveTrackedPick && livePickStatus && (
        <div
          className="px-4 py-2.5 border-b text-xs space-y-1 tabular-nums"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--four-soft)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold" style={{ color: 'var(--text)' }}>
              Tracking Over {currentOverStats.over} · Pick: {liveTrackedPick.bucket}
            </span>
            <span className="font-extrabold text-[11px]" style={{ color: livePickStatus.color }}>
              {livePickStatus.text}
            </span>
          </div>
          <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            Live: <strong>{currentOverStats.runs} runs</strong> ({currentOverStats.legalBalls}/6 balls bowled)
          </p>
        </div>
      )}

      <div className="p-4">
        <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
          Call the runs in Over {activeOver ?? 'next'} before ball 1.{' '}
          <strong style={{ color: 'var(--text-secondary)' }}>10 pts</strong> exact ·{' '}
          <strong style={{ color: 'var(--text-secondary)' }}>3 pts</strong> close.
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
            <span style={{ color: 'var(--text-secondary)' }}>Log in to play &amp; climb the board.</span>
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
                    {isPicked ? 'Locked in' : b.hint}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs py-1" style={{ color: 'var(--text-muted)' }}>
            Waiting for next innings or cycle to open predictions.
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
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Pick a bucket above — your live over tracker will appear once the over starts.
              </p>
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
                      {p.points === null ? 'Live / Pending' : `+${p.points} pts`}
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
