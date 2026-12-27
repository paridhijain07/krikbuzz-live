import { useAuth } from '../context/AuthContext.jsx';

export function LeaderboardPanel({ leaderboard, loading, error, lastScoredOver }) {
  const { user } = useAuth();

  return (
    <section className="panel overflow-hidden" aria-label="Prediction leaderboard">
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text)' }}>
          Leaderboard
        </h2>
        {lastScoredOver && (
          <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Ov {lastScoredOver.over}: {lastScoredOver.actualRuns} ({lastScoredOver.actualBucket})
          </span>
        )}
      </div>

      {loading ? (
        <div className="p-4 space-y-2 animate-pulse" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-7 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
          ))}
        </div>
      ) : error ? (
        <p role="alert" className="p-4 text-xs" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      ) : leaderboard.length === 0 ? (
        <p className="p-4 text-xs" style={{ color: 'var(--text-muted)' }}>
          No scored predictions yet. Standings update at the end of every over.
        </p>
      ) : (
        <table className="w-full text-left border-collapse text-xs tabular-nums">
          <thead>
            <tr
              className="border-b uppercase tracking-wider text-[10px]"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
            >
              <th className="py-2 pl-4 pr-2 font-semibold w-8">#</th>
              <th className="py-2 px-2 font-semibold">Fan</th>
              <th className="py-2 px-2 text-right font-semibold">Exact</th>
              <th className="py-2 pl-2 pr-4 text-right font-semibold">Pts</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {leaderboard.slice(0, 8).map((entry) => {
              const isMe = user && user.id === entry.userId;
              return (
                <tr
                  key={entry.userId}
                  style={{ backgroundColor: isMe ? 'var(--brand-soft)' : 'transparent' }}
                >
                  <td
                    className="py-2.5 pl-4 pr-2 font-bold"
                    style={{ color: entry.rank === 1 ? 'var(--six)' : 'var(--text-muted)' }}
                  >
                    {entry.rank}
                  </td>
                  <td className="py-2.5 px-2 font-semibold truncate max-w-[155px]">
                    <span>{entry.name}</span>
                    {isMe && <span className="ml-1 text-[10px] font-bold" style={{ color: 'var(--brand)' }}>(You)</span>}
                    {entry.streak >= 2 && (
                      <span
                        title={`${entry.streak} consecutive scoring overs`}
                        className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded"
                        style={{ backgroundColor: 'var(--six-soft)', color: 'var(--six)' }}
                      >
                        {entry.streak}x streak
                      </span>
                    )}
                  </td>
                  <td
                    className="py-2.5 px-2 text-right"
                    style={{ color: 'var(--text-muted)' }}
                    title={entry.accuracy !== undefined ? `${entry.accuracy}% hit rate` : undefined}
                  >
                    {entry.exactHits}
                  </td>
                  <td className="py-2.5 pl-2 pr-4 text-right font-bold" style={{ color: 'var(--text)' }}>
                    {entry.points}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
