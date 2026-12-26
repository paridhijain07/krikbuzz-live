import { useMemo, useState } from 'react';

export function MomentumChart({ balls = [], innings = 1, battingTeam = '', predictedOvers = [] }) {
  const [selectedOver, setSelectedOver] = useState(null);

  const overs = useMemo(() => {
    const map = new Map();
    for (const b of balls) {
      if (b.innings !== innings) continue;
      const cur = map.get(b.over) || { over: b.over, runs: 0, wickets: 0, fours: 0, sixes: 0 };
      cur.runs += b.runs;
      if (b.wicket) cur.wickets += 1;
      if (b.runs === 4 && !b.extraType) cur.fours += 1;
      if (b.runs === 6 && !b.extraType) cur.sixes += 1;
      map.set(b.over, cur);
    }
    return [...map.values()].sort((a, b) => a.over - b.over);
  }, [balls, innings]);

  const maxRuns = Math.max(12, ...overs.map((o) => o.runs));
  const activeOver = overs.length > 0 ? overs[overs.length - 1].over : null;
  const inspected =
    overs.find((o) => o.over === selectedOver) ||
    (overs.length > 0 ? overs[overs.length - 1] : null);

  return (
    <section className="panel overflow-hidden" aria-label="Over by over run momentum">
      <div
        className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider">Over Momentum</h2>
          {battingTeam && (
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              · {battingTeam} (Inn {innings})
            </span>
          )}
        </div>

        {inspected ? (
          <div className="text-xs tabular-nums flex items-center gap-2">
            <span className="font-bold">Over {inspected.over}:</span>
            <span>{inspected.runs} runs</span>
            {inspected.wickets > 0 && (
              <span className="font-bold" style={{ color: 'var(--wicket)' }}>
                · {inspected.wickets}W
              </span>
            )}
            {(inspected.fours > 0 || inspected.sixes > 0) && (
              <span style={{ color: 'var(--text-muted)' }}>
                ({inspected.fours}×4, {inspected.sixes}×6)
              </span>
            )}
          </div>
        ) : (
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Waiting for over 1…
          </span>
        )}
      </div>

      <div className="px-4 pt-4 pb-3">
        {overs.length === 0 ? (
          <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
            Runs per over chart will appear as balls are bowled.
          </p>
        ) : (
          <>
            <div className="flex items-end gap-1.5 h-24 w-full" role="list" aria-label="Runs scored each over">
              {Array.from({ length: Math.max(10, overs[overs.length - 1].over) }, (_, idx) => {
                const overNum = idx + 1;
                const data = overs.find((o) => o.over === overNum);
                const heightPct = data ? Math.max(8, Math.round((data.runs / maxRuns) * 100)) : 0;
                const isActive = overNum === activeOver;
                const isSelected = inspected?.over === overNum;
                const isPredicted = predictedOvers.includes(overNum);

                return (
                  <button
                    key={overNum}
                    type="button"
                    disabled={!data}
                    onMouseEnter={() => data && setSelectedOver(overNum)}
                    onClick={() => data && setSelectedOver(overNum)}
                    aria-label={
                      data
                        ? `Over ${overNum}: ${data.runs} runs, ${data.wickets} wickets`
                        : `Over ${overNum}: not bowled yet`
                    }
                    className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1 cursor-pointer disabled:cursor-default group"
                  >
                    {/* Wicket dots above bar */}
                    <div className="flex flex-col gap-0.5 items-center min-h-[8px]">
                      {data &&
                        Array.from({ length: Math.min(3, data.wickets) }, (_, wIdx) => (
                          <span
                            key={wIdx}
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: 'var(--wicket)' }}
                          />
                        ))}
                    </div>

                    {/* Bar */}
                    <div className="w-full flex-1 flex items-end">
                      {data ? (
                        <div
                          className="w-full rounded-t-xs transition-all duration-200"
                          style={{
                            height: `${heightPct}%`,
                            backgroundColor: isActive
                              ? 'var(--brand)'
                              : isSelected
                              ? 'var(--ink)'
                              : data.runs >= 11
                              ? 'var(--six)'
                              : 'var(--border-strong)',
                            outline: isPredicted ? '2px solid var(--four)' : 'none',
                            outlineOffset: '1px',
                          }}
                        />
                      ) : (
                        <div
                          className="w-full h-1 rounded-xs opacity-40"
                          style={{ backgroundColor: 'var(--border)' }}
                        />
                      )}
                    </div>

                    {/* Over number */}
                    <span
                      className="text-[10px] tabular-nums leading-none"
                      style={{
                        color: isActive || isSelected ? 'var(--text)' : 'var(--text-muted)',
                        fontWeight: isActive || isSelected ? 700 : 500,
                      }}
                    >
                      {overNum}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs inline-block" style={{ backgroundColor: 'var(--brand)' }} />
                Current over
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs inline-block" style={{ backgroundColor: 'var(--six)' }} />
                Big over (11+)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: 'var(--wicket)' }} />
                Wicket
              </span>
              {predictedOvers.length > 0 && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs inline-block border-2" style={{ borderColor: 'var(--four)' }} />
                  Your pick
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
