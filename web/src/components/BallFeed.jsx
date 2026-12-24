function getEventPill(ball) {
  if (ball.wicket) return { text: 'OUT', bg: 'var(--danger)', fg: '#ffffff' };
  if (ball.extraType === 'wide') return { text: `${ball.runs} WD`, bg: 'var(--warning-soft)', fg: 'var(--warning)' };
  if (ball.extraType === 'noball') return { text: `${ball.runs} NB`, bg: 'var(--warning-soft)', fg: 'var(--warning)' };
  if (ball.runs === 6) return { text: 'SIX', bg: 'var(--six)', fg: '#ffffff' };
  if (ball.runs === 4) return { text: 'FOUR', bg: 'var(--four)', fg: '#ffffff' };
  if (ball.runs === 0) return { text: 'DOT', bg: 'var(--surface-muted)', fg: 'var(--text-muted)' };
  return { text: `${ball.runs} RUN${ball.runs > 1 ? 'S' : ''}`, bg: 'var(--accent-soft)', fg: 'var(--accent)' };
}

export function BallFeed({ balls, loading }) {
  const recent = [...balls].reverse().slice(0, 40);

  return (
    <section className="card p-4 sm:p-5" aria-label="Ball by ball commentary">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-base font-bold">Live Commentary</h2>
        <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {balls.length} deliveries this cycle
        </span>
      </div>

      {loading && recent.length === 0 ? (
        <div className="space-y-2.5" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 rounded-lg" style={{ backgroundColor: 'var(--surface-muted)' }} />
          ))}
        </div>
      ) : recent.length === 0 ? (
        <p className="text-sm py-6 text-center" style={{ color: 'var(--text-muted)' }}>
          No deliveries yet. Waiting for the bowler to run in...
        </p>
      ) : (
        <ol className="space-y-2.5 list-none m-0 p-0">
          {recent.map((ball) => {
            const pill = getEventPill(ball);
            return (
              <li
                key={ball.seq}
                className="p-3 rounded-lg border flex gap-3 items-start"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
              >
                <div className="shrink-0 flex flex-col items-center gap-1 min-w-[3.25rem]">
                  <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {ball.over}.{ball.ball}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded text-[11px] font-extrabold tracking-wide"
                    style={{ backgroundColor: pill.bg, color: pill.fg }}
                  >
                    {pill.text}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold mb-0.5" style={{ color: 'var(--text-muted)' }}>
                    {ball.bowler} to {ball.batter}
                    <span className="ml-2 opacity-60">#{ball.seq}</span>
                  </p>
                  <p className="text-sm leading-snug break-words">
                    {ball.commentary || (
                      <span style={{ color: 'var(--text-muted)' }}>
                        {ball.wicket
                          ? `${ball.batter} dismissed by ${ball.bowler}.`
                          : `${ball.runs} run${ball.runs === 1 ? '' : 's'} off ${ball.bowler}.`}
                      </span>
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
