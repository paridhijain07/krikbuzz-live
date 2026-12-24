import { useAuth } from '../context/AuthContext.jsx';
import { TrophyIcon } from './Icons.jsx';

function rankBadgeStyle(rank) {
  if (rank === 1) return { bg: 'linear-gradient(135deg, #fbbf24, #d97706)', fg: '#1e1b05' };
  if (rank === 2) return { bg: 'linear-gradient(135deg, #cbd5e1, #64748b)', fg: '#0f172a' };
  if (rank === 3) return { bg: 'linear-gradient(135deg, #f59e0b, #92400e)', fg: '#ffffff' };
  return { bg: 'var(--surface-muted)', fg: 'var(--text-muted)' };
}

export function LeaderboardPanel({ leaderboard, loading, error, lastScoredOver }) {
  const { user } = useAuth();

  return (
    <section className="kb-card overflow-hidden" aria-label="Prediction leaderboard">
      <div
        className="px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <span
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center"
            style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }}
          >
            <TrophyIcon className="w-4 h-4" />
          </span>
          <h2 className="text-sm font-extrabold tracking-tight">Live Leaderboard</h2>
        </div>

        {lastScoredOver && (
          <span
            className="text-[11px] font-bold font-mono-num px-2 py-0.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            Ov {lastScoredOver.over}: {lastScoredOver.actualRuns} ({lastScoredOver.actualBucket})
          </span>
        )}
      </div>

      <div className="p-4 sm:p-5">
        {loading ? (
          <div className="space-y-2 animate-pulse" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 rounded-xl" style={{ backgroundColor: 'var(--surface-muted)' }} />
            ))}
          </div>
        ) : error ? (
          <p role="alert" className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        ) : leaderboard.length === 0 ? (
          <div className="py-5 text-center">
            <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              No points on the board yet
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Rankings update automatically after every completed over.
            </p>
          </div>
        ) : (
          <ol className="space-y-2 list-none m-0 p-0 tabular-nums">
            {leaderboard.slice(0, 8).map((entry) => {
              const badge = rankBadgeStyle(entry.rank);
              const isMe = user && user.id === entry.userId;
              return (
                <li
                  key={entry.userId}
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl border text-sm"
                  style={{
                    backgroundColor: isMe ? 'var(--accent-soft)' : 'var(--surface-elevated)',
                    borderColor: isMe ? 'var(--accent-border)' : 'transparent',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-extrabold shrink-0 font-mono-num"
                      style={{ background: badge.bg, color: badge.fg }}
                    >
                      {entry.rank}
                    </span>
                    <span className="font-bold truncate">
                      {entry.name}
                      {isMe && (
                        <span className="ml-1.5 text-[10px] font-extrabold uppercase" style={{ color: 'var(--accent)' }}>
                          (You)
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {entry.exactHits} exact
                    </span>
                    <span
                      className="font-extrabold font-mono-num text-sm"
                      style={{ color: 'var(--accent)' }}
                    >
                      {entry.points}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
