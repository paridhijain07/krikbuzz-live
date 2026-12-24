export function LeaderboardPanel({ leaderboard, loading, error, lastScoredOver }) {
  return (
    <section className="card p-4 sm:p-5" aria-label="Prediction leaderboard">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-base font-bold">Leaderboard</h2>
        {lastScoredOver && (
          <span className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
            Over {lastScoredOver.over}: {lastScoredOver.actualRuns} runs ({lastScoredOver.actualBucket})
          </span>
        )}
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-9 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
          ))}
        </div>
      ) : error ? (
        <p role="alert" className="text-xs" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      ) : leaderboard.length === 0 ? (
        <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
          No scored predictions yet. Be the first on the board!
        </p>
      ) : (
        <ol className="space-y-1.5 list-none m-0 p-0 tabular-nums">
          {leaderboard.slice(0, 10).map((entry) => (
            <li
              key={entry.userId}
              className="flex items-center justify-between px-3 py-2 rounded-lg text-sm"
              style={{ backgroundColor: 'var(--surface-muted)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-extrabold shrink-0"
                  style={{
                    backgroundColor: entry.rank === 1 ? 'var(--accent)' : 'var(--surface)',
                    color: entry.rank === 1 ? '#ffffff' : 'var(--text-muted)',
                  }}
                >
                  {entry.rank}
                </span>
                <span className="font-semibold truncate">{entry.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {entry.exactHits} exact
                </span>
                <span className="font-extrabold" style={{ color: 'var(--accent)' }}>
                  {entry.points} pts
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
