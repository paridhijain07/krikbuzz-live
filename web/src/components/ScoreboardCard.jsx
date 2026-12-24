import { useState } from 'react';

function ballBadge(ball) {
  if (ball.wicket) return { label: 'W', bg: 'var(--danger)', fg: '#ffffff' };
  if (ball.extraType === 'wide') return { label: `${ball.runs}WD`, bg: 'var(--warning-soft)', fg: 'var(--warning)' };
  if (ball.extraType === 'noball') return { label: `${ball.runs}NB`, bg: 'var(--warning-soft)', fg: 'var(--warning)' };
  if (ball.runs === 6) return { label: '6', bg: 'var(--six)', fg: '#ffffff' };
  if (ball.runs === 4) return { label: '4', bg: 'var(--four)', fg: '#ffffff' };
  if (ball.runs === 0) return { label: '•', bg: 'var(--surface-muted)', fg: 'var(--text-muted)' };
  return { label: String(ball.runs), bg: 'var(--surface-muted)', fg: 'var(--text)' };
}

export function ScoreboardCard({
  scoreboard,
  loading,
  error,
  notificationsEnabled,
  onToggleNotifications,
  notificationsSupported,
}) {
  const [selectedInnings, setSelectedInnings] = useState(null);

  if (loading && (!scoreboard || scoreboard.lastSeq === 0)) {
    return (
      <section className="card p-4 sm:p-5" aria-busy="true">
        <div className="h-5 w-40 rounded mb-3" style={{ backgroundColor: 'var(--surface-muted)' }} />
        <div className="h-10 w-56 rounded mb-2" style={{ backgroundColor: 'var(--surface-muted)' }} />
        <div className="h-4 w-72 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
      </section>
    );
  }

  if (error && !scoreboard) {
    return (
      <section className="card p-4 sm:p-5" role="alert">
        <p className="text-sm font-medium" style={{ color: 'var(--danger)' }}>
          Could not load scoreboard: {error}
        </p>
      </section>
    );
  }

  if (!scoreboard) {
    return (
      <section className="card p-4 sm:p-5">
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Waiting for the first ball of the match...
        </p>
      </section>
    );
  }

  const activeInningsTab = selectedInnings ?? scoreboard.innings;
  const tabInnings = activeInningsTab === 1 ? scoreboard.innings1 : scoreboard.innings2;
  const recentBalls = scoreboard.cycleBalls.slice(-12);

  const liveAnnouncement = `${scoreboard.battingTeam} ${scoreboard.runs} for ${scoreboard.wickets} in ${scoreboard.overs} overs, run rate ${scoreboard.runRate.toFixed(2)}${
    scoreboard.target ? `, target ${scoreboard.target}` : ''
  }`;

  return (
    <section className="card overflow-hidden" aria-label="Live Scoreboard">
      {/* Screen-reader live score region */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
            <span className="live-dot" aria-hidden="true" />
            <span style={{ color: 'var(--danger)' }}>Live</span>
            <span style={{ color: 'var(--text-muted)' }}>•</span>
            <span style={{ color: 'var(--text-muted)' }}>
              {scoreboard.teams[0]} vs {scoreboard.teams[1]}
            </span>
            <span
              className="px-2 py-0.5 rounded-full text-[11px]"
              style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
            >
              Cycle #{scoreboard.cycle}
            </span>
          </div>

          {notificationsSupported && (
            <button
              type="button"
              onClick={onToggleNotifications}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
              style={{
                borderColor: notificationsEnabled ? 'var(--accent)' : 'var(--border)',
                backgroundColor: notificationsEnabled ? 'var(--accent-soft)' : 'transparent',
                color: notificationsEnabled ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {notificationsEnabled ? 'Wicket alerts: ON' : 'Enable wicket alerts'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider mb-0.5" style={{ color: 'var(--accent)' }}>
              Innings {scoreboard.innings} • {scoreboard.battingTeam}
            </p>
            <div className="flex items-baseline gap-2.5">
              <span className="text-3xl sm:text-4xl font-black tabular-nums tracking-tight">
                {scoreboard.runs}/{scoreboard.wickets}
              </span>
              <span className="text-base sm:text-lg font-semibold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                ({scoreboard.overs} ov)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 sm:gap-5 text-xs sm:text-sm tabular-nums">
            <div>
              <span className="block text-[11px] uppercase" style={{ color: 'var(--text-muted)' }}>CRR</span>
              <span className="font-bold">{scoreboard.runRate.toFixed(2)}</span>
            </div>
            {scoreboard.target !== null && (
              <div>
                <span className="block text-[11px] uppercase" style={{ color: 'var(--text-muted)' }}>Target</span>
                <span className="font-bold">{scoreboard.target}</span>
              </div>
            )}
            {scoreboard.requiredRate !== null && (
              <div>
                <span className="block text-[11px] uppercase" style={{ color: 'var(--text-muted)' }}>RRR</span>
                <span className="font-bold">{scoreboard.requiredRate.toFixed(2)}</span>
              </div>
            )}
          </div>
        </div>

        {scoreboard.result ? (
          <p
            className="mt-3 text-sm font-semibold px-3 py-2 rounded-lg"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {scoreboard.result} — next cycle starting soon
          </p>
        ) : scoreboard.innings === 2 && scoreboard.runsNeeded !== null ? (
          <p className="mt-2.5 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
            {scoreboard.battingTeam} need <strong style={{ color: 'var(--text)' }}>{scoreboard.runsNeeded}</strong> runs from{' '}
            <strong style={{ color: 'var(--text)' }}>{scoreboard.ballsRemaining}</strong> balls
          </p>
        ) : (
          <p className="mt-2.5 text-xs" style={{ color: 'var(--text-muted)' }}>
            1st innings in progress • {scoreboard.bowlingTeam} bowling
          </p>
        )}

        {/* Recent balls strip */}
        <div className="mt-4 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-1.5 flex-wrap" aria-label="Recent deliveries">
            <span className="text-xs font-semibold mr-1" style={{ color: 'var(--text-muted)' }}>
              Recent:
            </span>
            {recentBalls.length === 0 ? (
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>No balls bowled yet</span>
            ) : (
              recentBalls.map((b) => {
                const badge = ballBadge(b);
                return (
                  <span
                    key={b.seq}
                    title={`Over ${b.over}.${b.ball} — ${b.batter} off ${b.bowler}`}
                    className="min-w-[1.75rem] h-7 px-1.5 rounded-full inline-flex items-center justify-center text-xs font-bold tabular-nums"
                    style={{ backgroundColor: badge.bg, color: badge.fg }}
                  >
                    {badge.label}
                  </span>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Collapsible / Tabbed Batting & Bowling Mini-Scorecard */}
      <div className="border-t px-4 sm:px-5 py-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Scorecard
          </span>
          <div className="flex gap-1" role="tablist" aria-label="Innings scorecard">
            {[1, 2].map((inn) => (
              <button
                key={inn}
                type="button"
                role="tab"
                aria-selected={activeInningsTab === inn}
                onClick={() => setSelectedInnings(inn)}
                className="px-2.5 py-1 rounded text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: activeInningsTab === inn ? 'var(--accent)' : 'var(--surface)',
                  color: activeInningsTab === inn ? '#ffffff' : 'var(--text-muted)',
                }}
              >
                {scoreboard.teams[inn - 1]} ({inn === 1 ? `${scoreboard.innings1.runs}/${scoreboard.innings1.wickets}` : `${scoreboard.innings2.runs}/${scoreboard.innings2.wickets}`})
              </button>
            ))}
          </div>
        </div>

        {tabInnings.batters.length === 0 ? (
          <p className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
            Innings {activeInningsTab} has not started yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg p-2.5 overflow-x-auto" style={{ backgroundColor: 'var(--surface)' }}>
              <table className="w-full text-left border-collapse tabular-nums">
                <thead>
                  <tr style={{ color: 'var(--text-muted)' }} className="border-b" >
                    <th className="py-1 font-semibold">Batter</th>
                    <th className="py-1 text-right font-semibold">R</th>
                    <th className="py-1 text-right font-semibold">B</th>
                    <th className="py-1 text-right font-semibold">4s</th>
                    <th className="py-1 text-right font-semibold">6s</th>
                  </tr>
                </thead>
                <tbody>
                  {tabInnings.batters.map((b) => (
                    <tr key={b.name} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                      <td className="py-1.5 pr-2 font-medium truncate max-w-[140px]">
                        {b.name}
                        {!b.out && <span style={{ color: 'var(--accent)' }}> *</span>}
                      </td>
                      <td className="py-1.5 text-right font-bold">{b.runs}</td>
                      <td className="py-1.5 text-right" style={{ color: 'var(--text-muted)' }}>{b.balls}</td>
                      <td className="py-1.5 text-right" style={{ color: 'var(--text-muted)' }}>{b.fours}</td>
                      <td className="py-1.5 text-right" style={{ color: 'var(--text-muted)' }}>{b.sixes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-lg p-2.5 overflow-x-auto" style={{ backgroundColor: 'var(--surface)' }}>
              <table className="w-full text-left border-collapse tabular-nums">
                <thead>
                  <tr style={{ color: 'var(--text-muted)' }} className="border-b">
                    <th className="py-1 font-semibold">Bowler</th>
                    <th className="py-1 text-right font-semibold">O</th>
                    <th className="py-1 text-right font-semibold">R</th>
                    <th className="py-1 text-right font-semibold">W</th>
                    <th className="py-1 text-right font-semibold">Econ</th>
                  </tr>
                </thead>
                <tbody>
                  {tabInnings.bowlers.map((bw) => (
                    <tr key={bw.name} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                      <td className="py-1.5 pr-2 font-medium truncate max-w-[140px]">{bw.name}</td>
                      <td className="py-1.5 text-right" style={{ color: 'var(--text-muted)' }}>{bw.overs}</td>
                      <td className="py-1.5 text-right">{bw.runs}</td>
                      <td className="py-1.5 text-right font-bold">{bw.wickets}</td>
                      <td className="py-1.5 text-right" style={{ color: 'var(--text-muted)' }}>{bw.economy.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
