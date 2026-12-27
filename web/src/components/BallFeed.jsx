import { useState } from 'react';

function getOutcome(ball) {
  if (ball.wicket) {
    return {
      chip: 'W',
      chipBg: 'var(--wicket)',
      chipFg: '#ffffff',
      rowBg: 'var(--wicket-soft)',
      headline: 'OUT',
      major: true,
    };
  }
  if (ball.extraType === 'wide') {
    return {
      chip: `${ball.runs}wd`,
      chipBg: 'var(--surface-muted)',
      chipFg: 'var(--text-secondary)',
      rowBg: 'transparent',
      headline: `${ball.runs} wide`,
      major: false,
    };
  }
  if (ball.extraType === 'noball') {
    return {
      chip: `${ball.runs}nb`,
      chipBg: 'var(--surface-muted)',
      chipFg: 'var(--text-secondary)',
      rowBg: 'transparent',
      headline: `${ball.runs} no-ball`,
      major: false,
    };
  }
  if (ball.runs === 6) {
    return {
      chip: '6',
      chipBg: 'var(--six)',
      chipFg: '#ffffff',
      rowBg: 'var(--six-soft)',
      headline: 'SIX',
      major: true,
    };
  }
  if (ball.runs === 4) {
    return {
      chip: '4',
      chipBg: 'var(--four)',
      chipFg: '#ffffff',
      rowBg: 'var(--four-soft)',
      headline: 'FOUR',
      major: true,
    };
  }
  if (ball.runs === 0) {
    return {
      chip: '•',
      chipBg: 'var(--surface-muted)',
      chipFg: 'var(--text-muted)',
      rowBg: 'transparent',
      headline: 'no run',
      major: false,
    };
  }
  return {
    chip: String(ball.runs),
    chipBg: 'var(--surface-muted)',
    chipFg: 'var(--text)',
    rowBg: 'transparent',
    headline: `${ball.runs} run${ball.runs > 1 ? 's' : ''}`,
    major: false,
  };
}

export function BallFeed({ balls, loading }) {
  const [filter, setFilter] = useState('all'); // 'all' | 'boundaries' | 'wickets'
  const [visibleCount, setVisibleCount] = useState(18);

  const overTotals = new Map();
  let boundaryCount = 0;
  let wicketCount = 0;

  for (const b of balls) {
    const key = `${b.innings}-${b.over}`;
    const entry = overTotals.get(key) || { runs: 0, wickets: 0 };
    entry.runs += b.runs;
    if (b.wicket) {
      entry.wickets += 1;
      wicketCount += 1;
    }
    if (!b.extraType && (b.runs === 4 || b.runs === 6)) {
      boundaryCount += 1;
    }
    overTotals.set(key, entry);
  }

  const allFiltered = [...balls].reverse().filter((b) => {
    if (filter === 'boundaries') return !b.extraType && (b.runs === 4 || b.runs === 6);
    if (filter === 'wickets') return Boolean(b.wicket);
    return true;
  });

  const visibleBalls = allFiltered.slice(0, visibleCount);
  const remainingCount = Math.max(0, allFiltered.length - visibleBalls.length);

  return (
    <section className="panel overflow-hidden" aria-label="Ball by ball commentary">
      {/* Compact Filter Strip */}
      <div
        className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
      >
        <div className="flex items-center gap-1.5" role="group" aria-label="Filter commentary">
          {[
            { id: 'all', label: `All (${balls.length})` },
            { id: 'boundaries', label: `4s & 6s (${boundaryCount})` },
            { id: 'wickets', label: `Wickets (${wicketCount})` },
          ].map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setFilter(opt.id);
                  setVisibleCount(18);
                }}
                className="px-2.5 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer tabular-nums"
                style={{
                  backgroundColor: active ? 'var(--ink)' : 'var(--surface)',
                  color: active ? 'var(--ink-text)' : 'var(--text-secondary)',
                  borderColor: active ? 'var(--ink)' : 'var(--border)',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
          Showing {visibleBalls.length} of {allFiltered.length}
        </span>
      </div>

      {loading && balls.length === 0 ? (
        <div className="p-4 space-y-2.5 animate-pulse" aria-busy="true">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
          ))}
        </div>
      ) : visibleBalls.length === 0 ? (
        <p className="py-10 px-4 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          {balls.length === 0
            ? 'No deliveries yet. Waiting for the opening ball…'
            : `No ${filter} yet in this cycle.`}
        </p>
      ) : (
        <div className="max-h-[460px] overflow-y-auto kb-scroll">
          <ol className="divide-y list-none m-0 p-0" style={{ borderColor: 'var(--border)' }}>
            {visibleBalls.map((ball, idx) => {
              const out = getOutcome(ball);
              const overInfo = overTotals.get(`${ball.innings}-${ball.over}`);
              const isOverEnd =
                filter === 'all' &&
                ball.legal &&
                ball.ball === 6 &&
                (idx === 0 ||
                  visibleBalls[idx - 1].over !== ball.over ||
                  visibleBalls[idx - 1].innings !== ball.innings);

              return (
                <li key={ball.seq} style={{ borderColor: 'var(--border)' }}>
                  {isOverEnd && overInfo && (
                    <div
                      className="px-4 py-1.5 border-b flex items-center justify-between text-[11px] font-bold uppercase tracking-wider tabular-nums"
                      style={{
                        backgroundColor: 'var(--surface-muted)',
                        borderColor: 'var(--border)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span>End of over {ball.over}</span>
                      <span>
                        {overInfo.runs} runs · {overInfo.wickets} wkt{overInfo.wickets === 1 ? '' : 's'}
                      </span>
                    </div>
                  )}

                  {out.major ? (
                    <div
                      className={`px-4 py-3 flex gap-3 items-start ${idx === 0 ? 'ball-enter' : ''}`}
                      style={{ backgroundColor: out.rowBg }}
                    >
                      <div className="shrink-0 flex items-center gap-2 pt-0.5">
                        <span className="text-xs font-bold tabular-nums w-8" style={{ color: 'var(--text-muted)' }}>
                          {ball.over}.{ball.ball}
                        </span>
                        <span
                          className="w-7 h-6 rounded inline-flex items-center justify-center text-xs font-bold tabular-nums"
                          style={{ backgroundColor: out.chipBg, color: out.chipFg }}
                        >
                          {out.chip}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold mb-0.5" style={{ color: 'var(--text)' }}>
                          {ball.bowler} to {ball.batter},{' '}
                          <span
                            style={{
                              color: ball.wicket
                                ? 'var(--wicket)'
                                : ball.runs === 6
                                ? 'var(--six)'
                                : 'var(--four)',
                            }}
                          >
                            {out.headline}
                          </span>
                        </p>
                        <p className="text-sm leading-snug break-words" style={{ color: 'var(--text-secondary)' }}>
                          {ball.commentary || `${ball.batter} faces ${ball.bowler} on ${ball.over}.${ball.ball}.`}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`px-4 py-2 flex items-baseline gap-3 text-[13px] ${idx === 0 ? 'ball-enter' : ''}`}
                    >
                      <span className="text-xs font-semibold tabular-nums w-8 shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {ball.over}.{ball.ball}
                      </span>
                      <span
                        className="w-7 h-5 rounded inline-flex items-center justify-center text-[11px] font-bold tabular-nums shrink-0"
                        style={{ backgroundColor: out.chipBg, color: out.chipFg }}
                      >
                        {out.chip}
                      </span>
                      <p className="min-w-0 flex-1 leading-snug break-words" style={{ color: 'var(--text-secondary)' }}>
                        <strong className="font-semibold" style={{ color: 'var(--text)' }}>
                          {ball.bowler.split(' ').pop()} to {ball.batter.split(' ').pop()}
                        </strong>
                        {' · '}
                        {ball.commentary || out.headline}
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          {remainingCount > 0 && (
            <div className="p-2.5 text-center border-t" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}>
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 18)}
                className="px-3 py-1 rounded text-xs font-semibold border cursor-pointer"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--text-secondary)',
                }}
              >
                Show older deliveries ({remainingCount} more)
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
