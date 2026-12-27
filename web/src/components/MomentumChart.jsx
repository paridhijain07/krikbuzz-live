import { useMemo, useState } from 'react';
import { getTeamMeta } from './Icons.jsx';

function buildWormSeries(balls, innings) {
  const overMap = new Map();
  for (const b of balls) {
    if (b.innings !== innings) continue;
    const entry = overMap.get(b.over) || { over: b.over, runs: 0, wickets: 0 };
    entry.runs += b.runs;
    if (b.wicket) entry.wickets += 1;
    overMap.set(b.over, entry);
  }
  const sorted = [...overMap.values()].sort((a, b) => a.over - b.over);
  if (sorted.length === 0) return [];

  let cumulativeRuns = 0;
  let cumulativeWickets = 0;
  const points = [{ over: 0, runs: 0, wickets: 0, overWickets: 0 }];
  for (const o of sorted) {
    cumulativeRuns += o.runs;
    cumulativeWickets += o.wickets;
    points.push({
      over: o.over,
      runs: cumulativeRuns,
      wickets: cumulativeWickets,
      overWickets: o.wickets,
    });
  }
  return points;
}

export function MomentumChart({
  balls = [],
  innings = 1,
  teams = ['India', 'Australia'],
  battingTeam = '',
  predictedOvers = [],
}) {
  const [mode, setMode] = useState('manhattan'); // 'manhattan' | 'worm'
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

  const worm1 = useMemo(() => buildWormSeries(balls, 1), [balls]);
  const worm2 = useMemo(() => buildWormSeries(balls, 2), [balls]);

  const maxRuns = Math.max(12, ...overs.map((o) => o.runs));
  const activeOver = overs.length > 0 ? overs[overs.length - 1].over : null;
  const inspected =
    overs.find((o) => o.over === selectedOver) ||
    (overs.length > 0 ? overs[overs.length - 1] : null);

  const team1Meta = getTeamMeta(teams[0]);
  const team2Meta = getTeamMeta(teams[1]);

  // Worm SVG coordinates (viewBox 0 0 400 110)
  const wormMaxOvers = Math.max(
    10,
    worm1[worm1.length - 1]?.over || 0,
    worm2[worm2.length - 1]?.over || 0
  );
  const wormMaxRuns = Math.max(
    40,
    worm1[worm1.length - 1]?.runs || 0,
    worm2[worm2.length - 1]?.runs || 0
  );
  const toX = (ov) => 22 + (ov / wormMaxOvers) * 366;
  const toY = (r) => 94 - (r / wormMaxRuns) * 80;
  const toPath = (series) =>
    series.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.over).toFixed(1)} ${toY(p.runs).toFixed(1)}`).join(' ');

  const latestCommonOver = worm2.length > 1 ? worm2[worm2.length - 1].over : null;
  const inn1AtCommon = latestCommonOver
    ? worm1.find((p) => p.over === latestCommonOver) || worm1[worm1.length - 1]
    : null;
  const inn2AtCommon = latestCommonOver ? worm2[worm2.length - 1] : null;

  return (
    <section className="panel overflow-hidden" aria-label="Match momentum charts">
      <div
        className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded border overflow-hidden text-[11px] font-bold" style={{ borderColor: 'var(--border-strong)' }}>
            <button
              type="button"
              aria-pressed={mode === 'manhattan'}
              onClick={() => setMode('manhattan')}
              className="px-2.5 py-1 cursor-pointer transition-colors"
              style={{
                backgroundColor: mode === 'manhattan' ? 'var(--ink)' : 'var(--surface)',
                color: mode === 'manhattan' ? 'var(--ink-text)' : 'var(--text-secondary)',
              }}
            >
              Manhattan
            </button>
            <button
              type="button"
              aria-pressed={mode === 'worm'}
              onClick={() => setMode('worm')}
              className="px-2.5 py-1 cursor-pointer transition-colors"
              style={{
                backgroundColor: mode === 'worm' ? 'var(--ink)' : 'var(--surface)',
                color: mode === 'worm' ? 'var(--ink-text)' : 'var(--text-secondary)',
              }}
            >
              Worm
            </button>
          </div>
          {battingTeam && mode === 'manhattan' && (
            <span className="text-[11px] hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
              {battingTeam} (Inn {innings})
            </span>
          )}
        </div>

        {mode === 'manhattan' ? (
          inspected ? (
            <div className="text-xs tabular-nums flex items-center gap-2">
              <span className="font-bold">Ov {inspected.over}:</span>
              <span>{inspected.runs} runs</span>
              {inspected.wickets > 0 && (
                <span className="font-bold" style={{ color: 'var(--wicket)' }}>
                  · {inspected.wickets}W
                </span>
              )}
              {(inspected.fours > 0 || inspected.sixes > 0) && (
                <span className="hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
                  ({inspected.fours}×4, {inspected.sixes}×6)
                </span>
              )}
            </div>
          ) : (
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Waiting for over 1…</span>
          )
        ) : inn1AtCommon && inn2AtCommon ? (
          <span className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            After Ov {latestCommonOver}: <strong>{team1Meta.code} {inn1AtCommon.runs}/{inn1AtCommon.wickets}</strong> vs{' '}
            <strong>{team2Meta.code} {inn2AtCommon.runs}/{inn2AtCommon.wickets}</strong>
          </span>
        ) : (
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Cumulative runs by over</span>
        )}
      </div>

      <div className="px-4 pt-3.5 pb-3">
        {mode === 'manhattan' ? (
          overs.length === 0 ? (
            <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
              Runs per over will appear as deliveries are bowled.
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
                      className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1 cursor-pointer disabled:cursor-default"
                    >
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
                          <div className="w-full h-1 rounded-xs opacity-40" style={{ backgroundColor: 'var(--border)' }} />
                        )}
                      </div>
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
          )
        ) : worm1.length <= 1 ? (
          <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
            Worm comparison will appear once over 1 is underway.
          </p>
        ) : (
          <div>
            <svg viewBox="0 0 400 110" className="w-full h-28 overflow-visible" role="img" aria-label="Innings cumulative runs worm chart">
              {/* Subtle horizontal gridlines */}
              {[0, 0.5, 1].map((frac) => {
                const y = 94 - frac * 80;
                const val = Math.round(wormMaxRuns * frac);
                return (
                  <g key={frac}>
                    <line x1="22" y1={y} x2="388" y2={y} stroke="var(--border)" strokeWidth="1" strokeDasharray="2 2" />
                    <text x="18" y={y + 3} textAnchor="end" fontSize="8" fill="var(--text-muted)">
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Innings 1 worm line */}
              <path d={toPath(worm1)} fill="none" stroke={team1Meta.bg} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              {worm1.filter((p) => p.overWickets > 0).map((p) => (
                <circle key={`w1-${p.over}`} cx={toX(p.over)} cy={toY(p.runs)} r="3" fill="var(--wicket)" stroke="var(--surface)" strokeWidth="1" />
              ))}

              {/* Innings 2 worm line */}
              {worm2.length > 1 && (
                <>
                  <path d={toPath(worm2)} fill="none" stroke={team2Meta.bg} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  {worm2.filter((p) => p.overWickets > 0).map((p) => (
                    <circle key={`w2-${p.over}`} cx={toX(p.over)} cy={toY(p.runs)} r="3" fill="var(--wicket)" stroke="var(--surface)" strokeWidth="1" />
                  ))}
                </>
              )}

              {/* X-axis labels */}
              {[0, Math.round(wormMaxOvers / 2), wormMaxOvers].map((ov) => (
                <text key={ov} x={toX(ov)} y="106" textAnchor="middle" fontSize="8" fill="var(--text-muted)">
                  Ov {ov}
                </text>
              ))}
            </svg>

            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: team1Meta.bg }} />
                {teams[0]} (Inn 1)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: team2Meta.bg }} />
                {teams[1]} (Inn 2)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: 'var(--wicket)' }} />
                Wicket
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
