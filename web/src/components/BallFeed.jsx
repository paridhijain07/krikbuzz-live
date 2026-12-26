import { useState } from 'react';

function getOutcome(ball) {
  if (ball.wicket) {
    return {
      chip: 'W',
      chipBg: 'var(--wicket)',
      chipFg: '#ffffff',
      rowBg: 'var(--wicket-soft)',
      headline: 'OUT',
    };
  }
  if (ball.extraType === 'wide') {
    return {
      chip: `${ball.runs}wd`,
      chipBg: 'var(--surface-muted)',
      chipFg: 'var(--text-secondary)',
      rowBg: 'transparent',
      headline: `${ball.runs} wide`,
    };
  }
  if (ball.extraType === 'noball') {
    return {
      chip: `${ball.runs}nb`,
      chipBg: 'var(--surface-muted)',
      chipFg: 'var(--text-secondary)',
      rowBg: 'transparent',
      headline: `${ball.runs} no-ball`,
    };
  }
  if (ball.runs === 6) {
    return {
      chip: '6',
      chipBg: 'var(--six)',
      chipFg: '#ffffff',
      rowBg: 'var(--six-soft)',
      headline: 'SIX',
    };
  }
  if (ball.runs === 4) {
    return {
      chip: '4',
      chipBg: 'var(--four)',
      chipFg: '#ffffff',
      rowBg: 'var(--four-soft)',
      headline: 'FOUR',
    };
  }
  if (ball.runs === 0) {
    return {
      chip: '•',
      chipBg: 'var(--surface-muted)',
      chipFg: 'var(--text-muted)',
      rowBg: 'transparent',
      headline: 'no run',
    };
  }
  return {
    chip: String(ball.runs),
    chipBg: 'var(--surface-muted)',
    chipFg: 'var(--text)',
    rowBg: 'transparent',
    headline: `${ball.runs} run${ball.runs > 1 ? 's' : ''}`,
  };
}

export function BallFeed({ balls, loading }) {
  const [filter, setFilter] = useState('all'); // 'all' | 'boundaries' | 'wickets'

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

  const filtered = [...balls]
    .reverse()
    .filter((b) => {
      if (filter === 'boundaries') return !b.extraType && (b.runs === 4 || b.runs === 6);
      if (filter === 'wickets') return Boolean(b.wicket);
      return true;
    })
    .slice(0, 50);

  return (
    <section className="panel overflow-hidden" aria-label="Ball by ball commentary">
      {/* Interactive Filter Strip */}
      <div
        className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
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
                onClick={() => setFilter(opt.id)}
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
      </div>

      {loading && balls.length === 0 ? (
        <div className="p-4 space-y-3 animate-pulse" aria-busy="true">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-10 px-4 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          {balls.length === 0
            ? 'No deliveries yet. Waiting for the opening ball…'
            : `No ${filter} yet in this cycle.`}
        </p>
      ) : (
        <ol className="divide-y list-none m-0 p-0" style={{ borderColor: 'var(--border)' }}>
          {filtered.map((ball, idx) => {
            const out = getOutcome(ball);
            const overInfo = overTotals.get(`${ball.innings}-${ball.over}`);
            const isOverEnd =
              filter === 'all' &&
              ball.legal &&
              ball.ball === 6 &&
              (idx === 0 || filtered[idx - 1].over !== ball.over || filtered[idx - 1].innings !== ball.innings);

            return (
              <li key={ball.seq} style={{ borderColor: 'var(--border)' }}>
                {isOverEnd && overInfo && (
                  <div
                    className="px-4 py-2 border-b flex items-center justify-between text-xs font-semibold tabular-nums"
                    style={{
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <span>End of over {ball.over}</span>
                    <span>
                      {overInfo.runs} runs · {overInfo.wickets} wicket{overInfo.wickets === 1 ? '' : 's'}
                    </span>
                  </div>
                )}

                <div
                  className={`px-4 py-3.5 flex gap-3.5 items-start ${idx === 0 ? 'ball-enter' : ''}`}
                  style={{ backgroundColor: out.rowBg }}
                >
                  <div className="shrink-0 w-10 text-center">
                    <span className="block text-xs font-bold tabular-nums mb-1.5" style={{ color: 'var(--text-muted)' }}>
                      {ball.over}.{ball.ball}
                    </span>
                    <span
                      className="w-8 h-6 rounded inline-flex items-center justify-center text-xs font-bold tabular-nums"
                      style={{ backgroundColor: out.chipBg, color: out.chipFg }}
                    >
                      {out.chip}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold mb-0.5" style={{ color: 'var(--text)' }}>
                      {ball.bowler} to {ball.batter},{' '}
                      <span
                        style={{
                          color: ball.wicket
                            ? 'var(--wicket)'
                            : ball.runs === 6
                            ? 'var(--six)'
                            : ball.runs === 4
                            ? 'var(--four)'
                            : 'var(--text-secondary)',
                        }}
                      >
                        {out.headline}
                      </span>
                    </p>
                    <p className="text-sm leading-relaxed break-words" style={{ color: 'var(--text-secondary)' }}>
                      {ball.commentary || `${ball.batter} faces ${ball.bowler} on ${ball.over}.${ball.ball}.`}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
