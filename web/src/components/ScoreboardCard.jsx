import { useState } from 'react';
import { BellIcon, TeamCrest, VolumeIcon } from './Icons.jsx';

function getBallChip(ball) {
  if (ball.wicket) return { label: 'W', bg: 'var(--wicket)', fg: '#ffffff', border: 'var(--wicket)' };
  if (ball.extraType === 'wide') return { label: `${ball.runs}wd`, bg: 'var(--extra-soft)', fg: 'var(--text-secondary)', border: 'var(--border-strong)' };
  if (ball.extraType === 'noball') return { label: `${ball.runs}nb`, bg: 'var(--extra-soft)', fg: 'var(--text-secondary)', border: 'var(--border-strong)' };
  if (ball.runs === 6) return { label: '6', bg: 'var(--six)', fg: '#ffffff', border: 'var(--six)' };
  if (ball.runs === 4) return { label: '4', bg: 'var(--four)', fg: '#ffffff', border: 'var(--four)' };
  if (ball.runs === 0) return { label: '•', bg: 'var(--surface-subtle)', fg: 'var(--text-muted)', border: 'var(--border)' };
  return { label: String(ball.runs), bg: 'var(--surface)', fg: 'var(--text)', border: 'var(--border-strong)' };
}

function getLiveCallout(ball) {
  if (!ball) return null;
  if (ball.wicket) {
    return {
      label: 'WICKET',
      text: `${ball.bowler} dismisses ${ball.batter} on ${ball.over}.${ball.ball}!`,
      bg: 'var(--wicket)',
      fg: '#ffffff',
    };
  }
  if (ball.runs === 6 && !ball.extraType) {
    return {
      label: 'SIX',
      text: `${ball.batter} clears the ropes off ${ball.bowler}!`,
      bg: 'var(--six)',
      fg: '#ffffff',
    };
  }
  if (ball.runs === 4 && !ball.extraType) {
    return {
      label: 'FOUR',
      text: `${ball.batter} finds the boundary off ${ball.bowler}!`,
      bg: 'var(--four)',
      fg: '#ffffff',
    };
  }
  return null;
}

function getChaseVerdict(scoreboard) {
  if (scoreboard.completed || scoreboard.innings !== 2 || scoreboard.requiredRate === null) return null;
  const diff = scoreboard.runRate - scoreboard.requiredRate;
  if (diff >= 1.2) return { text: `${scoreboard.battingTeam} cruising ahead of the rate`, tone: 'var(--four)' };
  if (diff >= -0.6) return { text: 'Finely poised — every ball counts', tone: 'var(--six)' };
  return { text: `${scoreboard.bowlingTeam} turning up the pressure`, tone: 'var(--wicket)' };
}

export function ScoreboardCard({
  scoreboard,
  loading,
  error,
  socketStatus,
  viewerCount = 0,
  notificationsEnabled,
  onToggleNotifications,
  notificationsSupported,
  soundEnabled,
  onToggleSound,
}) {
  if (loading && (!scoreboard || scoreboard.lastSeq === 0)) {
    return (
      <section className="panel p-5 animate-pulse" aria-busy="true">
        <div className="h-3.5 w-36 rounded mb-4" style={{ backgroundColor: 'var(--surface-muted)' }} />
        <div className="h-10 w-64 rounded mb-2" style={{ backgroundColor: 'var(--surface-muted)' }} />
        <div className="h-4 w-52 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
      </section>
    );
  }

  if (error && !scoreboard) {
    return (
      <section className="panel p-5" role="alert">
        <p className="text-sm font-medium" style={{ color: 'var(--danger)' }}>
          Could not load match data: {error}
        </p>
      </section>
    );
  }

  if (!scoreboard) {
    return (
      <section className="panel p-5">
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Waiting for the first delivery…
        </p>
      </section>
    );
  }

  const activeInnings = scoreboard.innings === 1 ? scoreboard.innings1 : scoreboard.innings2;
  const lastBall = scoreboard.cycleBalls[scoreboard.cycleBalls.length - 1] || null;
  const activeBatters = activeInnings.batters.filter((b) => !b.out).slice(-2);
  const currentBowler = lastBall
    ? activeInnings.bowlers.find((bw) => bw.name === lastBall.bowler) ||
      activeInnings.bowlers[activeInnings.bowlers.length - 1]
    : activeInnings.bowlers[activeInnings.bowlers.length - 1];

  // Current over 6-ball visual slot tracker
  const activeInningsBalls = scoreboard.cycleBalls.filter((b) => b.innings === scoreboard.innings);
  const currentOverNum =
    activeInningsBalls.length > 0 ? activeInningsBalls[activeInningsBalls.length - 1].over : 1;
  const thisOverBalls = activeInningsBalls.filter((b) => b.over === currentOverNum);
  const thisOverRuns = thisOverBalls.reduce((sum, b) => sum + b.runs, 0);
  const legalInThisOver = thisOverBalls.filter((b) => b.legal).length;
  const emptySlots = Math.max(0, 6 - legalInThisOver);

  const callout = getLiveCallout(lastBall);
  const projectedScore =
    scoreboard.innings === 1 && scoreboard.legalBalls >= 6
      ? Math.round(scoreboard.runRate * 20)
      : null;
  const chaseVerdict = getChaseVerdict(scoreboard);
  const progressPct =
    scoreboard.innings === 2 && scoreboard.target
      ? Math.min(100, Math.round((scoreboard.runs / scoreboard.target) * 100))
      : Math.min(100, Math.round((scoreboard.legalBalls / 120) * 100));

  const liveAnnouncement = `${scoreboard.battingTeam} ${scoreboard.runs} for ${scoreboard.wickets} in ${scoreboard.overs} overs, run rate ${scoreboard.runRate.toFixed(2)}${
    scoreboard.target ? `, target ${scoreboard.target}` : ''
  }`;

  return (
    <section
      className="panel overflow-hidden"
      style={{ borderTop: '3px solid var(--brand)' }}
      aria-label="Live Scoreboard"
    >
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Top broadcast bar */}
      <div
        className="px-4 sm:px-5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
      >
        <div className="flex items-center gap-2 font-semibold">
          <span className="inline-flex items-center gap-1.5 uppercase tracking-wider font-bold text-[11px]" style={{ color: 'var(--brand)' }}>
            <span className="live-pulse" aria-hidden="true" />
            Live
          </span>
          <span style={{ color: 'var(--border-strong)' }}>|</span>
          <span style={{ color: 'var(--text-secondary)' }}>T20 Match</span>
          <span style={{ color: 'var(--border-strong)' }}>•</span>
          <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Cycle {scoreboard.cycle}
          </span>
          {viewerCount > 0 && (
            <>
              <span style={{ color: 'var(--border-strong)' }}>•</span>
              <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {viewerCount} watching
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'Mute live ball sound cues' : 'Enable live ball sound cues'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer"
            style={{
              borderColor: soundEnabled ? 'var(--ink)' : 'var(--border)',
              backgroundColor: soundEnabled ? 'var(--ink)' : 'var(--surface)',
              color: soundEnabled ? 'var(--ink-text)' : 'var(--text-secondary)',
            }}
          >
            <VolumeIcon muted={!soundEnabled} />
            <span className="hidden sm:inline">{soundEnabled ? 'Sound on' : 'Sound'}</span>
          </button>

          {notificationsSupported && (
            <button
              type="button"
              onClick={onToggleNotifications}
              aria-pressed={notificationsEnabled}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer"
              style={{
                borderColor: notificationsEnabled ? 'var(--brand-border)' : 'var(--border)',
                backgroundColor: notificationsEnabled ? 'var(--brand-soft)' : 'var(--surface)',
                color: notificationsEnabled ? 'var(--brand)' : 'var(--text-secondary)',
              }}
            >
              <BellIcon />
              <span className="hidden sm:inline">{notificationsEnabled ? 'Alerts on' : 'Wicket alerts'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Dramatic Moment Banner (Wicket / Six / Four) */}
      {callout && (
        <div
          key={lastBall.seq}
          className="callout-pop px-4 sm:px-5 py-2 flex items-center gap-2.5 text-xs sm:text-sm font-bold"
          style={{ backgroundColor: callout.bg, color: callout.fg }}
        >
          <span className="px-1.5 py-0.5 rounded-xs text-[10px] tracking-widest uppercase bg-black/20 shrink-0">
            {callout.label}
          </span>
          <span className="truncate">{callout.text}</span>
        </div>
      )}

      {/* Score Comparison Stage */}
      <div className="px-4 sm:px-5 py-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2.5 flex-1 min-w-0">
            {/* Team 1 */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamCrest name={scoreboard.teams[0]} size="md" />
                <span
                  className={`text-base sm:text-lg truncate ${
                    scoreboard.innings === 1 ? 'font-bold' : 'font-medium'
                  }`}
                  style={{ color: scoreboard.innings === 1 ? 'var(--text)' : 'var(--text-muted)' }}
                >
                  {scoreboard.teams[0]}
                </span>
                {scoreboard.innings === 1 && !scoreboard.completed && (
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--brand)' }} aria-label="Batting now" />
                )}
              </div>
              <div className="flex items-baseline gap-2 shrink-0">
                <span
                  className="font-display text-3xl sm:text-4xl font-bold leading-none"
                  style={{ color: scoreboard.innings === 1 ? 'var(--text)' : 'var(--text-secondary)' }}
                >
                  {scoreboard.innings1.runs}/{scoreboard.innings1.wickets}
                </span>
                <span className="text-xs sm:text-sm tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  ({scoreboard.innings1.overs} ov)
                </span>
              </div>
            </div>

            {/* Team 2 */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamCrest name={scoreboard.teams[1]} size="md" />
                <span
                  className={`text-base sm:text-lg truncate ${
                    scoreboard.innings === 2 ? 'font-bold' : 'font-medium'
                  }`}
                  style={{ color: scoreboard.innings === 2 ? 'var(--text)' : 'var(--text-muted)' }}
                >
                  {scoreboard.teams[1]}
                </span>
                {scoreboard.innings === 2 && !scoreboard.completed && (
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--brand)' }} aria-label="Batting now" />
                )}
              </div>
              <div className="flex items-baseline gap-2 shrink-0">
                {scoreboard.innings === 2 || scoreboard.innings2.legalBalls > 0 ? (
                  <>
                    <span
                      className="font-display text-3xl sm:text-4xl font-bold leading-none"
                      style={{ color: scoreboard.innings === 2 ? 'var(--text)' : 'var(--text-secondary)' }}
                    >
                      {scoreboard.innings2.runs}/{scoreboard.innings2.wickets}
                    </span>
                    <span className="text-xs sm:text-sm tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      ({scoreboard.innings2.overs} ov)
                    </span>
                  </>
                ) : (
                  <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
                    Yet to bat
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Key Match Metrics */}
          <div
            className="flex md:flex-col justify-between md:justify-center gap-3 md:gap-2 md:pl-5 md:border-l pt-3 md:pt-0 border-t md:border-t-0 text-xs tabular-nums shrink-0"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex md:justify-between gap-3">
              <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>CRR</span>
              <span className="font-bold">{scoreboard.runRate.toFixed(2)}</span>
            </div>
            {scoreboard.target !== null ? (
              <div className="flex md:justify-between gap-3">
                <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>Target</span>
                <span className="font-bold">{scoreboard.target}</span>
              </div>
            ) : (
              <div className="flex md:justify-between gap-3">
                <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>Projected</span>
                <span className="font-bold">{projectedScore ? `~${projectedScore}` : '—'}</span>
              </div>
            )}
            {scoreboard.requiredRate !== null ? (
              <div className="flex md:justify-between gap-3">
                <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>RRR</span>
                <span className="font-bold" style={{ color: 'var(--brand)' }}>{scoreboard.requiredRate.toFixed(2)}</span>
              </div>
            ) : (
              <div className="flex md:justify-between gap-3">
                <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>4s / 6s</span>
                <span className="font-bold">{activeInnings.fours} / {activeInnings.sixes}</span>
              </div>
            )}
          </div>
        </div>

        {/* Plain-English Match Context + Progress Bar */}
        <div className="mt-3.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <p className="font-semibold" style={{ color: scoreboard.result ? 'var(--brand)' : 'var(--text)' }}>
              {scoreboard.result
                ? `${scoreboard.result} — next match cycle starting shortly.`
                : scoreboard.innings === 2 && scoreboard.runsNeeded !== null
                ? `${scoreboard.battingTeam} need ${scoreboard.runsNeeded} runs in ${scoreboard.ballsRemaining} balls`
                : `${scoreboard.battingTeam} batting · ${120 - scoreboard.legalBalls} balls left in 1st innings`}
            </p>
            {chaseVerdict && (
              <span className="text-xs font-bold" style={{ color: chaseVerdict.tone }}>
                {chaseVerdict.text}
              </span>
            )}
          </div>
          <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-muted)' }} aria-hidden="true">
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: 'var(--brand)' }}
            />
          </div>

          {/* Live Win Probability Bar */}
          {scoreboard.winProbability && (
            <div className="pt-2">
              <div className="flex items-center justify-between text-[11px] font-bold tabular-nums mb-1">
                <span style={{ color: '#1d4ed8' }}>
                  {scoreboard.teams[0]} {scoreboard.winProbability.team1Pct}%
                </span>
                <span className="uppercase tracking-wider text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Win Probability
                </span>
                <span style={{ color: '#d97706' }}>
                  {scoreboard.winProbability.team2Pct}% {scoreboard.teams[1]}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full overflow-hidden flex" aria-hidden="true">
                <div
                  className="h-full transition-all duration-500"
                  style={{ width: `${scoreboard.winProbability.team1Pct}%`, backgroundColor: '#1d4ed8' }}
                />
                <div
                  className="h-full transition-all duration-500"
                  style={{ width: `${scoreboard.winProbability.team2Pct}%`, backgroundColor: '#d97706' }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* On-crease Batters & Current Bowler Strip */}
      {(activeBatters.length > 0 || currentBowler) && (
        <div
          className="px-4 sm:px-5 py-2.5 border-t flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 text-xs tabular-nums"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {activeBatters.map((b) => {
              const isStriker = lastBall && lastBall.batter === b.name;
              const sr = b.balls > 0 ? Math.round((b.runs / b.balls) * 100) : 0;
              return (
                <span key={b.name}>
                  <strong style={{ color: 'var(--text)' }}>{b.name}</strong>
                  {isStriker && <span style={{ color: 'var(--brand)' }}>*</span>}{' '}
                  <span className="font-bold">{b.runs}</span>
                  <span style={{ color: 'var(--text-muted)' }}> ({b.balls})</span>
                  {b.balls >= 3 && (
                    <span className="hidden sm:inline ml-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      SR {sr}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
          {activeInnings.currentPartnership && activeInnings.currentPartnership.balls > 0 && (
            <span style={{ color: 'var(--text-muted)' }}>
              P&apos;ship:{' '}
              <strong style={{ color: 'var(--text)' }}>
                {activeInnings.currentPartnership.runs} ({activeInnings.currentPartnership.balls})
              </strong>
            </span>
          )}
          {currentBowler && (
            <span style={{ color: 'var(--text-muted)' }}>
              Bowler:{' '}
              <strong style={{ color: 'var(--text)' }}>{currentBowler.name}</strong>{' '}
              <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
                {currentBowler.wickets}/{currentBowler.runs} ({currentBowler.overs})
              </span>
            </span>
          )}
        </div>
      )}

      {/* Visual 6-Ball "This Over" Slot Tracker */}
      <div
        className="px-4 sm:px-5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
        aria-label={`Over ${currentOverNum} progress`}
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-wider mr-1" style={{ color: 'var(--text-muted)' }}>
            Over {currentOverNum}
          </span>
          {thisOverBalls.map((b) => {
            const chip = getBallChip(b);
            return (
              <span
                key={b.seq}
                title={`Over ${b.over}.${b.ball} — ${b.bowler} to ${b.batter}`}
                className="min-w-[1.75rem] h-7 px-1.5 rounded-full inline-flex items-center justify-center text-xs font-bold tabular-nums border ball-enter"
                style={{
                  backgroundColor: chip.bg,
                  color: chip.fg,
                  borderColor: chip.border,
                }}
              >
                {chip.label}
              </span>
            );
          })}
          {Array.from({ length: emptySlots }, (_, i) => (
            <span
              key={`empty-${i}`}
              aria-hidden="true"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center border border-dashed text-[10px]"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
            >
              {legalInThisOver + i + 1}
            </span>
          ))}
        </div>

        <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
          <strong>{thisOverRuns}</strong> runs · {emptySlots === 0 ? 'Over complete' : `${emptySlots} ball${emptySlots === 1 ? '' : 's'} left`}
        </span>
      </div>

      {/* Live Next-Ball Anticipation Tick Bar */}
      {socketStatus === 'live' && !scoreboard.completed && (
        <div className="h-[2px] w-full overflow-hidden" style={{ backgroundColor: 'var(--surface-muted)' }} aria-hidden="true">
          <div
            key={lastBall?.seq ?? 0}
            className="h-full w-full next-ball-bar"
            style={{ backgroundColor: 'var(--brand)' }}
          />
        </div>
      )}
    </section>
  );
}

export function FullScorecard({ scoreboard }) {
  const [selectedInnings, setSelectedInnings] = useState(null);

  if (!scoreboard) {
    return (
      <section className="panel p-6 text-center">
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Scorecard will populate once play begins.
        </p>
      </section>
    );
  }

  const activeTab = selectedInnings ?? scoreboard.innings;
  const inn = activeTab === 1 ? scoreboard.innings1 : scoreboard.innings2;

  return (
    <section className="panel overflow-hidden" aria-label="Full Scorecard">
      <div
        className="px-4 sm:px-5 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-4" role="tablist" aria-label="Innings selector">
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
                className="py-3 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer"
                style={{
                  borderColor: active ? 'var(--brand)' : 'transparent',
                  color: active ? 'var(--text)' : 'var(--text-muted)',
                }}
              >
                {scoreboard.teams[num - 1]} ({data.runs}/{data.wickets})
              </button>
            );
          })}
        </div>
      </div>

      {inn.batters.length === 0 ? (
        <p className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Innings {activeTab} has not started yet.
        </p>
      ) : (
        <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm tabular-nums">
              <thead>
                <tr
                  className="text-[11px] uppercase tracking-wider border-b"
                  style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                >
                  <th className="py-2.5 px-4 font-semibold">Batting</th>
                  <th className="py-2.5 px-2.5 text-right font-semibold">R</th>
                  <th className="py-2.5 px-2.5 text-right font-semibold">B</th>
                  <th className="py-2.5 px-2.5 text-right font-semibold">4s</th>
                  <th className="py-2.5 px-2.5 text-right font-semibold">6s</th>
                  <th className="py-2.5 px-4 text-right font-semibold">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {inn.batters.map((b) => {
                  const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={b.name}>
                      <td className="py-2.5 px-4 font-medium">
                        {b.name}
                        {!b.out && (
                          <span className="ml-1.5 text-[11px] font-semibold" style={{ color: 'var(--brand)' }}>
                            not out
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-bold">{b.runs}</td>
                      <td className="py-2.5 px-2.5 text-right" style={{ color: 'var(--text-muted)' }}>{b.balls}</td>
                      <td className="py-2.5 px-2.5 text-right" style={{ color: 'var(--text-muted)' }}>{b.fours}</td>
                      <td className="py-2.5 px-2.5 text-right" style={{ color: 'var(--text-muted)' }}>{b.sixes}</td>
                      <td className="py-2.5 px-4 text-right text-xs" style={{ color: 'var(--text-muted)' }}>{sr}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div
              className="px-4 py-2.5 border-t flex flex-wrap justify-between gap-2 text-xs tabular-nums"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
            >
              <span>
                Extras: <strong style={{ color: 'var(--text)' }}>{inn.extras.total}</strong> (wd {inn.extras.wides}, nb {inn.extras.noballs})
              </span>
              <span>
                Total: <strong style={{ color: 'var(--text)' }}>{inn.runs}/{inn.wickets}</strong> ({inn.overs} ov, CRR {inn.runRate.toFixed(2)})
              </span>
            </div>
            {inn.fallOfWickets && inn.fallOfWickets.length > 0 && (
              <div
                className="px-4 py-2.5 border-t text-xs"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                <span className="font-bold uppercase tracking-wider text-[10px] mr-2" style={{ color: 'var(--text-muted)' }}>
                  Fall of wickets:
                </span>
                <span className="leading-relaxed tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {inn.fallOfWickets
                    .map((f) => `${f.wicketNo}-${f.runs} (${f.batter}, ${f.over})`)
                    .join(' · ')}
                </span>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm tabular-nums">
              <thead>
                <tr
                  className="text-[11px] uppercase tracking-wider border-b"
                  style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                >
                  <th className="py-2.5 px-4 font-semibold">Bowling</th>
                  <th className="py-2.5 px-2.5 text-right font-semibold">O</th>
                  <th className="py-2.5 px-2.5 text-right font-semibold">R</th>
                  <th className="py-2.5 px-2.5 text-right font-semibold">W</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {inn.bowlers.map((bw) => (
                  <tr key={bw.name}>
                    <td className="py-2.5 px-4 font-medium">{bw.name}</td>
                    <td className="py-2.5 px-2.5 text-right" style={{ color: 'var(--text-muted)' }}>{bw.overs}</td>
                    <td className="py-2.5 px-2.5 text-right">{bw.runs}</td>
                    <td className="py-2.5 px-2.5 text-right font-bold" style={{ color: bw.wickets > 0 ? 'var(--brand)' : 'var(--text)' }}>{bw.wickets}</td>
                    <td className="py-2.5 px-4 text-right text-xs" style={{ color: 'var(--text-muted)' }}>{bw.economy.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
