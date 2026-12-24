import { BoltIcon } from './Icons.jsx';

function getBallPresentation(ball) {
  if (ball.wicket) {
    return {
      pill: 'W',
      badgeBg: 'linear-gradient(135deg, #ef4444, #b91c1c)',
      badgeFg: '#ffffff',
      accentBorder: 'var(--danger)',
      rowBg: 'var(--danger-soft)',
      tag: 'WICKET',
    };
  }
  if (ball.extraType === 'wide') {
    return {
      pill: `${ball.runs}WD`,
      badgeBg: 'var(--warning-soft)',
      badgeFg: 'var(--warning)',
      accentBorder: 'transparent',
      rowBg: 'transparent',
      tag: 'WIDE',
    };
  }
  if (ball.extraType === 'noball') {
    return {
      pill: `${ball.runs}NB`,
      badgeBg: 'var(--warning-soft)',
      badgeFg: 'var(--warning)',
      accentBorder: 'var(--warning)',
      rowBg: 'transparent',
      tag: 'NO BALL',
    };
  }
  if (ball.runs === 6) {
    return {
      pill: '6',
      badgeBg: 'linear-gradient(135deg, #a855f7, #6d28d9)',
      badgeFg: '#ffffff',
      accentBorder: 'var(--six)',
      rowBg: 'var(--six-soft)',
      tag: 'MAXIMUM',
    };
  }
  if (ball.runs === 4) {
    return {
      pill: '4',
      badgeBg: 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
      badgeFg: '#ffffff',
      accentBorder: 'var(--four)',
      rowBg: 'var(--four-soft)',
      tag: 'BOUNDARY',
    };
  }
  if (ball.runs === 0) {
    return {
      pill: '•',
      badgeBg: 'var(--surface-muted)',
      badgeFg: 'var(--text-muted)',
      accentBorder: 'transparent',
      rowBg: 'transparent',
      tag: null,
    };
  }
  return {
    pill: String(ball.runs),
    badgeBg: 'var(--accent-soft)',
    badgeFg: 'var(--accent)',
    accentBorder: 'transparent',
    rowBg: 'transparent',
    tag: null,
  };
}

export function BallFeed({ balls, loading }) {
  // Compute over run totals so we can display crisp Over End summary dividers
  const overTotals = new Map();
  for (const b of balls) {
    const key = `${b.innings}-${b.over}`;
    const entry = overTotals.get(key) || { runs: 0, wickets: 0, legalBalls: 0 };
    entry.runs += b.runs;
    if (b.wicket) entry.wickets += 1;
    if (b.legal) entry.legalBalls += 1;
    overTotals.set(key, entry);
  }

  const recent = [...balls].reverse().slice(0, 48);

  return (
    <section className="kb-card overflow-hidden" aria-label="Ball by ball commentary">
      <div
        className="px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <span
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <BoltIcon className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight leading-none">
              Ball-by-Ball Commentary
            </h2>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Real-time deliveries with async AI lines
            </p>
          </div>
        </div>
        <span
          className="text-xs font-bold font-mono-num px-2.5 py-1 rounded-full"
          style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
        >
          {balls.length} balls
        </span>
      </div>

      {loading && recent.length === 0 ? (
        <div className="p-4 space-y-3 animate-pulse" aria-busy="true">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 rounded-xl" style={{ backgroundColor: 'var(--surface-muted)' }} />
          ))}
        </div>
      ) : recent.length === 0 ? (
        <div className="py-12 px-4 text-center">
          <p className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Match about to start
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Waiting for the bowler to steam in for the first delivery...
          </p>
        </div>
      ) : (
        <ol className="divide-y list-none m-0 p-0" style={{ borderColor: 'var(--border)' }}>
          {recent.map((ball, idx) => {
            const style = getBallPresentation(ball);
            const overKey = `${ball.innings}-${ball.over}`;
            const overInfo = overTotals.get(overKey);
            const isEndOfCompletedOver =
              ball.legal &&
              ball.ball === 6 &&
              (idx === 0 || recent[idx - 1].over !== ball.over || recent[idx - 1].innings !== ball.innings);

            return (
              <li key={ball.seq} style={{ borderColor: 'var(--border)' }}>
                {isEndOfCompletedOver && overInfo && (
                  <div
                    className="px-4 sm:px-5 py-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider border-b"
                    style={{
                      backgroundColor: 'var(--surface-elevated)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span>
                      End of Over {ball.over} (Innings {ball.innings})
                    </span>
                    <span className="font-mono-num" style={{ color: 'var(--accent)' }}>
                      {overInfo.runs} runs • {overInfo.wickets} wkt{overInfo.wickets === 1 ? '' : 's'}
                    </span>
                  </div>
                )}

                <div
                  className={`px-4 sm:px-5 py-3.5 flex gap-3.5 items-start transition-colors ${idx === 0 ? 'ball-enter' : ''}`}
                  style={{
                    backgroundColor: style.rowBg,
                    borderLeft: `3px solid ${style.accentBorder}`,
                  }}
                >
                  <div className="shrink-0 flex flex-col items-center gap-1.5 w-11">
                    <span
                      className="w-9 h-9 rounded-full inline-flex items-center justify-center text-xs font-extrabold font-mono-num shadow-xs"
                      style={{ background: style.badgeBg, color: style.badgeFg }}
                    >
                      {style.pill}
                    </span>
                    <span
                      className="text-[11px] font-bold font-mono-num"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {ball.over}.{ball.ball}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                        {ball.bowler} <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>to</span> {ball.batter}
                      </span>
                      {style.tag && (
                        <span
                          className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor:
                              ball.wicket
                                ? 'var(--danger-soft)'
                                : ball.runs === 6
                                ? 'var(--six-soft)'
                                : ball.runs === 4
                                ? 'var(--four-soft)'
                                : 'var(--warning-soft)',
                            color:
                              ball.wicket
                                ? 'var(--danger)'
                                : ball.runs === 6
                                ? 'var(--six)'
                                : ball.runs === 4
                                ? 'var(--four)'
                                : 'var(--warning)',
                          }}
                        >
                          {style.tag}
                        </span>
                      )}
                      <span className="text-[10px] font-mono-num ml-auto" style={{ color: 'var(--text-muted)' }}>
                        #{ball.seq}
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed break-words" style={{ color: 'var(--text-secondary)' }}>
                      {ball.commentary || (
                        <span className="italic" style={{ color: 'var(--text-muted)' }}>
                          {ball.wicket
                            ? `${ball.batter} is dismissed by ${ball.bowler}!`
                            : `${ball.runs} run${ball.runs === 1 ? '' : 's'} off ${ball.bowler}.`}
                        </span>
                      )}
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
