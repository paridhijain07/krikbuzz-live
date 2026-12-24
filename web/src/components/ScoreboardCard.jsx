import { useState } from 'react';
import { BellIcon, TeamCrest } from './Icons.jsx';

function getBallOrbStyle(ball) {
  if (ball.wicket) {
    return { label: 'W', bg: 'linear-gradient(135deg, #ef4444, #b91c1c)', fg: '#ffffff', shadow: '0 2px 10px rgba(239,68,68,0.45)' };
  }
  if (ball.extraType === 'wide') {
    return { label: `${ball.runs}wd`, bg: 'rgba(245, 158, 11, 0.22)', fg: '#fbbf24', border: '1px solid rgba(245,158,11,0.45)' };
  }
  if (ball.extraType === 'noball') {
    return { label: `${ball.runs}nb`, bg: 'rgba(245, 158, 11, 0.22)', fg: '#fbbf24', border: '1px solid rgba(245,158,11,0.45)' };
  }
  if (ball.runs === 6) {
    return { label: '6', bg: 'linear-gradient(135deg, #a855f7, #6d28d9)', fg: '#ffffff', shadow: '0 2px 10px rgba(168,85,247,0.45)' };
  }
  if (ball.runs === 4) {
    return { label: '4', bg: 'linear-gradient(135deg, #3b82f6, #1d4ed8)', fg: '#ffffff', shadow: '0 2px 10px rgba(59,130,246,0.45)' };
  }
  if (ball.runs === 0) {
    return { label: '•', bg: 'rgba(255,255,255,0.08)', fg: '#94a3b8', border: '1px solid rgba(255,255,255,0.1)' };
  }
  return { label: String(ball.runs), bg: 'rgba(255,255,255,0.14)', fg: '#f8fafc', border: '1px solid rgba(255,255,255,0.16)' };
}

export function ScoreboardCard({
  scoreboard,
  loading,
  error,
  socketStatus,
  notificationsEnabled,
  onToggleNotifications,
  notificationsSupported,
}) {
  if (loading && (!scoreboard || scoreboard.lastSeq === 0)) {
    return (
      <section className="kb-hero p-5 sm:p-6 animate-pulse" aria-busy="true">
        <div className="h-4 w-44 rounded-full mb-4 bg-white/10" />
        <div className="h-12 w-60 rounded-xl mb-3 bg-white/10" />
        <div className="h-4 w-72 rounded-full bg-white/10" />
      </section>
    );
  }

  if (error && !scoreboard) {
    return (
      <section className="kb-card p-5" role="alert">
        <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
          Could not load scoreboard: {error}
        </p>
      </section>
    );
  }

  if (!scoreboard) {
    return (
      <section className="kb-hero p-6">
        <p className="text-sm text-slate-300">Waiting for the first delivery...</p>
      </section>
    );
  }

  const activeInnings = scoreboard.innings === 1 ? scoreboard.innings1 : scoreboard.innings2;
  const recentBalls = scoreboard.cycleBalls.slice(-12);
  const lastBall = scoreboard.cycleBalls[scoreboard.cycleBalls.length - 1] || null;
  const activeBatters = activeInnings.batters.filter((b) => !b.out).slice(-2);
  const currentBowler = lastBall
    ? activeInnings.bowlers.find((bw) => bw.name === lastBall.bowler) || activeInnings.bowlers[activeInnings.bowlers.length - 1]
    : activeInnings.bowlers[activeInnings.bowlers.length - 1];

  const progressPct =
    scoreboard.innings === 2 && scoreboard.target
      ? Math.min(100, Math.round((scoreboard.runs / scoreboard.target) * 100))
      : Math.min(100, Math.round((scoreboard.legalBalls / 120) * 100));

  const liveAnnouncement = `${scoreboard.battingTeam} ${scoreboard.runs} for ${scoreboard.wickets} in ${scoreboard.overs} overs, run rate ${scoreboard.runRate.toFixed(2)}${
    scoreboard.target ? `, target ${scoreboard.target}` : ''
  }`;

  return (
    <section className="kb-hero overflow-hidden" aria-label="Live Scoreboard">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Top broadcast bar */}
      <div
        className="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 border-b"
        style={{ borderColor: 'var(--hero-border)', backgroundColor: 'rgba(0,0,0,0.18)' }}
      >
        <div className="flex items-center gap-2.5 text-xs font-semibold">
          <span className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-300 font-bold tracking-wider uppercase text-[10px]">
            <span className="live-dot" aria-hidden="true" />
            Live
          </span>
          <span className="text-slate-300">T20 International Sim</span>
          <span className="text-slate-500">•</span>
          <span className="text-indigo-300 font-mono-num text-[11px]">Cycle #{scoreboard.cycle}</span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
            style={{
              backgroundColor:
                socketStatus === 'live' ? 'rgba(99,102,241,0.24)' : 'rgba(245,158,11,0.2)',
              color: socketStatus === 'live' ? '#c7d2fe' : '#fcd34d',
            }}
          >
            {socketStatus === 'live'
              ? 'Stream live'
              : socketStatus === 'offline'
              ? 'Offline cache'
              : 'Syncing...'}
          </span>

          {notificationsSupported && (
            <button
              type="button"
              onClick={onToggleNotifications}
              aria-pressed={notificationsEnabled}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer"
              style={{
                borderColor: notificationsEnabled ? 'rgba(129,140,248,0.6)' : 'var(--hero-border)',
                backgroundColor: notificationsEnabled ? 'rgba(99,102,241,0.25)' : 'var(--hero-chip)',
                color: notificationsEnabled ? '#c7d2fe' : '#cbd5e1',
              }}
            >
              <BellIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{notificationsEnabled ? 'Alerts ON' : 'Wicket Alerts'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main score stage */}
      <div className="px-4 sm:px-6 py-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          {/* Batting team hero readout */}
          <div className="md:col-span-7 space-y-3">
            <div className="flex items-center gap-3">
              <TeamCrest name={scoreboard.battingTeam} size="lg" active />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white truncate">
                    {scoreboard.battingTeam}
                  </h1>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-md bg-indigo-500/25 text-indigo-200 border border-indigo-400/25">
                    Inn {scoreboard.innings}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  vs {scoreboard.bowlingTeam}
                  {scoreboard.innings === 2 && (
                    <span className="ml-2 text-slate-300 font-mono-num">
                      ({scoreboard.teams[0]} {scoreboard.innings1.runs}/{scoreboard.innings1.wickets})
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-extrabold font-mono-num tracking-tight text-white">
                {scoreboard.runs}/{scoreboard.wickets}
              </span>
              <span className="text-lg sm:text-xl font-bold font-mono-num text-slate-300">
                ({scoreboard.overs} ov)
              </span>
            </div>

            {/* Status / Chase line + visual progress bar */}
            <div className="space-y-1.5 max-w-md">
              {scoreboard.result ? (
                <p className="text-sm font-bold text-amber-300">
                  {scoreboard.result} — next cycle begins shortly
                </p>
              ) : scoreboard.innings === 2 && scoreboard.runsNeeded !== null ? (
                <p className="text-sm font-medium text-slate-200">
                  Need <span className="font-extrabold text-white font-mono-num">{scoreboard.runsNeeded}</span> runs from{' '}
                  <span className="font-extrabold text-white font-mono-num">{scoreboard.ballsRemaining}</span> balls
                </p>
              ) : (
                <p className="text-xs font-medium text-slate-300">
                  1st Innings • {120 - scoreboard.legalBalls} balls remaining
                </p>
              )}

              <div className="h-1.5 w-full rounded-full overflow-hidden bg-white/10" aria-hidden="true">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progressPct}%`,
                    background: 'linear-gradient(90deg, #6366f1, #38bdf8, #fbbf24)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Right metrics + On-Crease summary */}
          <div className="md:col-span-5 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl px-3 py-2.5" style={{ backgroundColor: 'var(--hero-chip)', border: '1px solid var(--hero-border)' }}>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">CRR</span>
                <span className="text-base sm:text-lg font-extrabold font-mono-num text-white">
                  {scoreboard.runRate.toFixed(2)}
                </span>
              </div>
              <div className="rounded-xl px-3 py-2.5" style={{ backgroundColor: 'var(--hero-chip)', border: '1px solid var(--hero-border)' }}>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {scoreboard.target !== null ? 'Target' : '4s / 6s'}
                </span>
                <span className="text-base sm:text-lg font-extrabold font-mono-num text-white">
                  {scoreboard.target !== null
                    ? scoreboard.target
                    : `${activeInnings.fours}/${activeInnings.sixes}`}
                </span>
              </div>
              <div className="rounded-xl px-3 py-2.5" style={{ backgroundColor: 'var(--hero-chip)', border: '1px solid var(--hero-border)' }}>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {scoreboard.requiredRate !== null ? 'RRR' : 'Extras'}
                </span>
                <span className="text-base sm:text-lg font-extrabold font-mono-num text-amber-300">
                  {scoreboard.requiredRate !== null
                    ? scoreboard.requiredRate.toFixed(2)
                    : activeInnings.extras.total}
                </span>
              </div>
            </div>

            {/* Active Batters & Bowler mini-bar */}
            {(activeBatters.length > 0 || currentBowler) && (
              <div
                className="rounded-xl p-3 text-xs space-y-2"
                style={{ backgroundColor: 'rgba(0,0,0,0.22)', border: '1px solid var(--hero-border)' }}
              >
                {activeBatters.length > 0 && (
                  <div className="space-y-1">
                    {activeBatters.map((b) => {
                      const isStriker = lastBall && lastBall.batter === b.name;
                      return (
                        <div key={b.name} className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-slate-100">
                            {b.name}
                            {isStriker && <span className="text-amber-400 ml-1">*</span>}
                          </span>
                          <span className="font-mono-num text-slate-300 shrink-0">
                            <strong className="text-white">{b.runs}</strong>
                            <span className="text-slate-400"> ({b.balls})</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {currentBowler && (
                  <div
                    className="pt-2 border-t flex items-center justify-between gap-2"
                    style={{ borderColor: 'var(--hero-border)' }}
                  >
                    <span className="text-slate-400 truncate">
                      Bowling: <strong className="text-slate-200">{currentBowler.name}</strong>
                    </span>
                    <span className="font-mono-num text-amber-300 font-bold shrink-0">
                      {currentBowler.wickets}/{currentBowler.runs} ({currentBowler.overs})
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Recent deliveries orb strip */}
        <div
          className="mt-5 pt-3.5 border-t flex items-center gap-2 overflow-x-auto kb-scroll"
          style={{ borderColor: 'var(--hero-border)' }}
          aria-label="Recent deliveries"
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
            Recent
          </span>
          {recentBalls.length === 0 ? (
            <span className="text-xs text-slate-400">No deliveries bowled yet</span>
          ) : (
            recentBalls.map((b, idx) => {
              const prev = idx > 0 ? recentBalls[idx - 1] : null;
              const newOverDivider = prev && (prev.over !== b.over || prev.innings !== b.innings);
              const orb = getBallOrbStyle(b);
              return (
                <div key={b.seq} className="flex items-center gap-2 shrink-0">
                  {newOverDivider && (
                    <span className="h-5 w-px bg-white/20 mx-0.5" aria-hidden="true" />
                  )}
                  <span
                    title={`Over ${b.over}.${b.ball} • ${b.bowler} to ${b.batter}`}
                    className="min-w-[2rem] h-8 px-2 rounded-full inline-flex items-center justify-center text-xs font-extrabold font-mono-num"
                    style={{
                      background: orb.bg,
                      color: orb.fg,
                      boxShadow: orb.shadow || 'none',
                      border: orb.border || 'none',
                    }}
                  >
                    {orb.label}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

export function FullScorecard({ scoreboard }) {
  const [selectedInnings, setSelectedInnings] = useState(null);

  if (!scoreboard) {
    return (
      <section className="kb-card p-6 text-center">
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Scorecard will appear once the match starts.
        </p>
      </section>
    );
  }

  const activeTab = selectedInnings ?? scoreboard.innings;
  const inn = activeTab === 1 ? scoreboard.innings1 : scoreboard.innings2;

  return (
    <section className="kb-card overflow-hidden" aria-label="Full Scorecard">
      <div
        className="px-4 sm:px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <h2 className="text-base font-extrabold tracking-tight">Full Scorecard</h2>
        <div
          className="inline-flex p-1 rounded-xl gap-1"
          style={{ backgroundColor: 'var(--surface-muted)' }}
          role="tablist"
          aria-label="Innings selector"
        >
          {[1, 2].map((num) => {
            const data = num === 1 ? scoreboard.innings1 : scoreboard.innings2;
            const active = activeTab === num;
            return (
              <button
                key={num}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedInnings(num)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--surface)' : 'transparent',
                  color: active ? 'var(--text)' : 'var(--text-muted)',
                  boxShadow: active ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                }}
              >
                {scoreboard.teams[num - 1]} ({data.runs}/{data.wickets})
              </button>
            );
          })}
        </div>
      </div>

      {inn.batters.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Innings {activeTab} has not begun yet.
          </p>
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-5">
          {/* Batting table */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-muted)' }}>
              Batting — {scoreboard.teams[activeTab - 1]}
            </h3>
            <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border)' }}>
              <table className="w-full text-left border-collapse text-sm tabular-nums">
                <thead>
                  <tr
                    className="text-[11px] uppercase tracking-wider border-b"
                    style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                  >
                    <th className="py-2.5 px-3 font-bold">Batter</th>
                    <th className="py-2.5 px-2 text-right font-bold">R</th>
                    <th className="py-2.5 px-2 text-right font-bold">B</th>
                    <th className="py-2.5 px-2 text-right font-bold">4s</th>
                    <th className="py-2.5 px-2 text-right font-bold">6s</th>
                    <th className="py-2.5 px-3 text-right font-bold">SR</th>
                  </tr>
                </thead>
                <tbody>
                  {inn.batters.map((b) => {
                    const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                    return (
                      <tr key={b.name} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                        <td className="py-2.5 px-3 font-semibold">
                          <span className="truncate block max-w-[160px]">
                            {b.name}
                            {!b.out && (
                              <span className="ml-1.5 text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                                not out
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold font-mono-num">{b.runs}</td>
                        <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{b.balls}</td>
                        <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{b.fours}</td>
                        <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{b.sixes}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>{sr}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-2 flex flex-wrap justify-between text-xs px-1" style={{ color: 'var(--text-muted)' }}>
              <span>
                Extras: <strong style={{ color: 'var(--text)' }}>{inn.extras.total}</strong> (wd {inn.extras.wides}, nb {inn.extras.noballs})
              </span>
              <span className="font-mono-num">
                Total: <strong style={{ color: 'var(--text)' }}>{inn.runs}/{inn.wickets}</strong> ({inn.overs} ov, CRR {inn.runRate.toFixed(2)})
              </span>
            </div>
          </div>

          {/* Bowling table */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-muted)' }}>
              Bowling — {scoreboard.teams[activeTab === 1 ? 1 : 0]}
            </h3>
            <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border)' }}>
              <table className="w-full text-left border-collapse text-sm tabular-nums">
                <thead>
                  <tr
                    className="text-[11px] uppercase tracking-wider border-b"
                    style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                  >
                    <th className="py-2.5 px-3 font-bold">Bowler</th>
                    <th className="py-2.5 px-2 text-right font-bold">O</th>
                    <th className="py-2.5 px-2 text-right font-bold">R</th>
                    <th className="py-2.5 px-2 text-right font-bold">W</th>
                    <th className="py-2.5 px-3 text-right font-bold">Econ</th>
                  </tr>
                </thead>
                <tbody>
                  {inn.bowlers.map((bw) => (
                    <tr key={bw.name} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                      <td className="py-2.5 px-3 font-semibold">{bw.name}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{bw.overs}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num">{bw.runs}</td>
                      <td className="py-2.5 px-2 text-right font-extrabold font-mono-num" style={{ color: bw.wickets > 0 ? 'var(--accent)' : 'var(--text)' }}>{bw.wickets}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>{bw.economy.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
