import { useState } from 'react';
import { apiFetch } from '../services/api.js';
import { getTeamMeta } from './Icons.jsx';

function getOrCreateGuestVoterId() {
  try {
    let id = localStorage.getItem('krikbuzz_voter_id');
    if (!id) {
      id = `g_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem('krikbuzz_voter_id', id);
    }
    return id;
  } catch {
    return 'guest';
  }
}

export function FanPollCard({ matchId, poll, onPollUpdate }) {
  const [voting, setVoting] = useState(false);
  const [error, setError] = useState('');

  if (!poll) return null;

  async function castVote(optionId) {
    setVoting(true);
    setError('');
    try {
      const updated = await apiFetch(`/api/matches/${matchId}/poll/vote`, {
        method: 'POST',
        body: { optionId, voterId: getOrCreateGuestVoterId() },
      });
      onPollUpdate(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setVoting(false);
    }
  }

  return (
    <section className="panel overflow-hidden" aria-label="Live fan poll">
      <div
        className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
      >
        <h2 className="text-xs font-bold uppercase tracking-wider">Fan Poll</h2>
        <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {poll.totalVotes} vote{poll.totalVotes === 1 ? '' : 's'}
        </span>
      </div>

      <div className="p-4 space-y-2.5">
        <p className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
          {poll.question}
        </p>

        {error && (
          <p role="alert" className="text-xs" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        )}

        <div className="space-y-2">
          {(poll.options || []).map((opt) => {
            const picked = poll.userVote === opt.id;
            const meta = getTeamMeta(opt.label);
            return (
              <button
                key={opt.id}
                type="button"
                disabled={voting}
                onClick={() => castVote(opt.id)}
                aria-pressed={picked}
                className="w-full text-left rounded border overflow-hidden relative cursor-pointer transition-colors disabled:opacity-60"
                style={{
                  borderColor: picked ? 'var(--ink)' : 'var(--border)',
                  backgroundColor: 'var(--surface)',
                }}
              >
                {/* Live percentage bar */}
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 transition-all duration-300 opacity-15"
                  style={{ width: `${poll.totalVotes > 0 ? opt.pct : 0}%`, backgroundColor: meta.bg }}
                />
                <div className="relative px-3 py-2 flex items-center justify-between text-xs tabular-nums">
                  <span className="font-bold flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
                    {opt.label}
                    {picked && (
                      <span className="text-[10px] uppercase font-bold" style={{ color: 'var(--brand)' }}>
                        · Your vote
                      </span>
                    )}
                  </span>
                  <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
                    {poll.totalVotes > 0 ? `${opt.pct}%` : 'Vote'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
