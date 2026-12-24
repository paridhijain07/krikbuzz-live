import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { TeamCrest } from '../components/Icons.jsx';
import { LeaderboardPanel } from '../components/LeaderboardPanel.jsx';
import { PredictionsPanel } from '../components/PredictionsPanel.jsx';
import { useMatchSocket } from '../hooks/useMatchSocket.js';
import { apiFetch } from '../services/api.js';
import { computeClientScoreboard } from '../services/scoreboard.js';

function getBallChip(ball) {
  if (ball.wicket) return { label: 'W', bg: 'var(--wicket)', fg: '#ffffff', border: 'var(--wicket)' };
  if (ball.extraType === 'wide') return { label: `${ball.runs}wd`, bg: 'var(--extra-soft)', fg: 'var(--text-secondary)', border: 'var(--border-strong)' };
  if (ball.extraType === 'noball') return { label: `${ball.runs}nb`, bg: 'var(--extra-soft)', fg: 'var(--text-secondary)', border: 'var(--border-strong)' };
  if (ball.runs === 6) return { label: '6', bg: 'var(--six)', fg: '#ffffff', border: 'var(--six)' };
  if (ball.runs === 4) return { label: '4', bg: 'var(--four)', fg: '#ffffff', border: 'var(--four)' };
  if (ball.runs === 0) return { label: '•', bg: 'var(--surface-subtle)', fg: 'var(--text-muted)', border: 'var(--border)' };
  return { label: String(ball.runs), bg: 'var(--surface)', fg: 'var(--text)', border: 'var(--border-strong)' };
}

export function HomePage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [leaderboard, setLeaderboard] = useState([]);
  const [lbLoading, setLbLoading] = useState(true);
  const [lastScoredOver, setLastScoredOver] = useState(null);
  const [leaderboardTrigger, setLeaderboardTrigger] = useState(0);

  const [recentChat, setRecentChat] = useState([]);
  const [chatLoading, setChatLoading] = useState(true);

  const handleChat = useCallback((msg) => {
    setRecentChat((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg].slice(-6);
    });
  }, []);

  const handleLeaderboard = useCallback((evt) => {
    if (Array.isArray(evt.leaderboard)) setLeaderboard(evt.leaderboard);
    setLastScoredOver({
      over: evt.over,
      actualRuns: evt.actualRuns,
      actualBucket: evt.actualBucket,
    });
    setLeaderboardTrigger((n) => n + 1);
  }, []);

  const { balls, status } = useMatchSocket('demo', {
    onChat: handleChat,
    onLeaderboard: handleLeaderboard,
  });

  useEffect(() => {
    let active = true;

    apiFetch('/api/matches')
      .then((data) => {
        if (active) {
          setMatches(data.matches || []);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    apiFetch('/api/matches/demo/leaderboard')
      .then((data) => {
        if (active) setLeaderboard(data.leaderboard || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLbLoading(false);
      });

    apiFetch('/api/matches/demo/chat?limit=6')
      .then((data) => {
        if (active) setRecentChat((data.messages || []).slice(-6));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setChatLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const featured = matches[0] || null;
  const featuredId = featured?.id || 'demo';

  const scoreboard = useMemo(() => {
    const teams = featured?.teams || ['India', 'Australia'];
    if (balls.length > 0) {
      return computeClientScoreboard(balls, teams, featured?.cycle || 1);
    }
    if (featured?.scoreboard) {
      return { ...featured.scoreboard, cycleBalls: [] };
    }
    return null;
  }, [balls, featured]);

  const activeInnings = scoreboard
    ? scoreboard.innings === 1
      ? scoreboard.innings1
      : scoreboard.innings2
    : null;

  const allBatters = useMemo(() => {
    if (!scoreboard) return [];
    return [...scoreboard.innings1.batters, ...scoreboard.innings2.batters]
      .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
      .slice(0, 4);
  }, [scoreboard]);

  const allBowlers = useMemo(() => {
    if (!scoreboard) return [];
    return [...scoreboard.innings1.bowlers, ...scoreboard.innings2.bowlers]
      .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
      .slice(0, 4);
  }, [scoreboard]);

  const latestBalls = scoreboard ? [...scoreboard.cycleBalls].reverse().slice(0, 5) : [];
  const recentStrip = scoreboard ? scoreboard.cycleBalls.slice(-10) : [];
  const activeBatters = activeInnings ? activeInnings.batters.filter((b) => !b.out).slice(-2) : [];
  const lastBall = scoreboard?.cycleBalls?.[scoreboard.cycleBalls.length - 1] || null;
  const currentBowler =
    activeInnings && lastBall
      ? activeInnings.bowlers.find((bw) => bw.name === lastBall.bowler) ||
        activeInnings.bowlers[activeInnings.bowlers.length - 1]
      : activeInnings?.bowlers?.[activeInnings.bowlers.length - 1] || null;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div
        className="pb-3.5 border-b flex flex-wrap items-end justify-between gap-3"
        style={{ borderColor: 'var(--border)' }}
      >
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight leading-none">
            Live Cricket Scores
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            Real-time ball-by-ball coverage, live match leaders, over predictions, and fan chat.
          </p>
        </div>
        <Link to={`/match/${featuredId}`} className="btn-brand px-4 py-2 rounded text-xs font-bold uppercase tracking-wider">
          Open Match Centre →
        </Link>
      </div>

      {loading && !scoreboard ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-pulse" aria-busy="true">
          <div className="lg:col-span-8 space-y-4">
            <div className="panel h-56" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="panel h-44" />
              <div className="panel h-44" />
            </div>
          </div>
          <div className="lg:col-span-4 space-y-4">
            <div className="panel h-48" />
            <div className="panel h-48" />
          </div>
        </div>
      ) : error && !scoreboard ? (
        <div role="alert" className="panel p-5">
          <p className="text-sm font-medium" style={{ color: 'var(--danger)' }}>
            Failed to load live matches: {error}
          </p>
        </div>
      ) : !scoreboard ? (
        <div className="panel p-8 text-center">
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            No live matches available right now.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Main Editorial Column */}
          <div className="lg:col-span-8 space-y-5">
            {/* Full-Width Featured Match Card */}
            <section
              className="panel overflow-hidden"
              style={{ borderTop: '3px solid var(--brand)' }}
              aria-label="Featured live match"
            >
              <div
                className="px-4 sm:px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
              >
                <div className="flex items-center gap-2 font-semibold">
                  <span
                    className="inline-flex items-center gap-1.5 uppercase tracking-wider font-bold text-[11px]"
                    style={{ color: 'var(--brand)' }}
                  >
                    <span className="live-pulse" aria-hidden="true" />
                    Live
                  </span>
                  <span style={{ color: 'var(--border-strong)' }}>|</span>
                  <span style={{ color: 'var(--text-secondary)' }}>Featured T20 Match</span>
                  <span style={{ color: 'var(--border-strong)' }}>•</span>
                  <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    Cycle {scoreboard.cycle}
                  </span>
                </div>
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  {status === 'live' ? 'Updating live' : 'Syncing…'}
                </span>
              </div>

              <div className="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-3 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TeamCrest name={scoreboard.teams[0]} size="md" />
                        <span
                          className={`text-lg truncate ${scoreboard.innings === 1 ? 'font-bold' : 'font-medium'}`}
                          style={{ color: scoreboard.innings === 1 ? 'var(--text)' : 'var(--text-muted)' }}
                        >
                          {scoreboard.teams[0]}
                        </span>
                        {scoreboard.innings === 1 && !scoreboard.completed && (
                          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--brand)' }} />
                        )}
                      </div>
                      <div className="flex items-baseline gap-2 shrink-0">
                        <span className="font-display text-3xl sm:text-4xl font-bold leading-none">
                          {scoreboard.innings1.runs}/{scoreboard.innings1.wickets}
                        </span>
                        <span className="text-xs sm:text-sm tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          ({scoreboard.innings1.overs})
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TeamCrest name={scoreboard.teams[1]} size="md" />
                        <span
                          className={`text-lg truncate ${scoreboard.innings === 2 ? 'font-bold' : 'font-medium'}`}
                          style={{ color: scoreboard.innings === 2 ? 'var(--text)' : 'var(--text-muted)' }}
                        >
                          {scoreboard.teams[1]}
                        </span>
                        {scoreboard.innings === 2 && !scoreboard.completed && (
                          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--brand)' }} />
                        )}
                      </div>
                      <div className="flex items-baseline gap-2 shrink-0">
                        {scoreboard.innings === 2 || scoreboard.innings2.legalBalls > 0 ? (
                          <>
                            <span className="font-display text-3xl sm:text-4xl font-bold leading-none">
                              {scoreboard.innings2.runs}/{scoreboard.innings2.wickets}
                            </span>
                            <span className="text-xs sm:text-sm tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              ({scoreboard.innings2.overs})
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

                  {/* Quick Match Metrics */}
                  <div
                    className="flex sm:flex-col justify-between sm:justify-center gap-3 sm:gap-2 sm:pl-5 sm:border-l pt-3 sm:pt-0 border-t sm:border-t-0 text-xs tabular-nums shrink-0"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="flex sm:justify-between gap-3">
                      <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>CRR</span>
                      <span className="font-bold">{scoreboard.runRate.toFixed(2)}</span>
                    </div>
                    {scoreboard.target !== null ? (
                      <div className="flex sm:justify-between gap-3">
                        <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>Target</span>
                        <span className="font-bold">{scoreboard.target}</span>
                      </div>
                    ) : (
                      <div className="flex sm:justify-between gap-3">
                        <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>4s / 6s</span>
                        <span className="font-bold">{activeInnings.fours} / {activeInnings.sixes}</span>
                      </div>
                    )}
                    {scoreboard.requiredRate !== null ? (
                      <div className="flex sm:justify-between gap-3">
                        <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>RRR</span>
                        <span className="font-bold" style={{ color: 'var(--brand)' }}>{scoreboard.requiredRate.toFixed(2)}</span>
                      </div>
                    ) : (
                      <div className="flex sm:justify-between gap-3">
                        <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>Open Ov</span>
                        <span className="font-bold">{scoreboard.openOver ?? '—'}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Situation + Recent balls */}
                <div className="mt-4 pt-3 border-t flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-sm font-semibold" style={{ color: scoreboard.result ? 'var(--brand)' : 'var(--text-secondary)' }}>
                    {scoreboard.result
                      ? scoreboard.result
                      : scoreboard.innings === 2 && scoreboard.runsNeeded !== null
                      ? `${scoreboard.battingTeam} need ${scoreboard.runsNeeded} runs in ${scoreboard.ballsRemaining} balls`
                      : `${scoreboard.battingTeam} batting · ${120 - scoreboard.legalBalls} balls left`}
                  </p>

                  {recentStrip.length > 0 && (
                    <div className="flex items-center gap-1">
                      {recentStrip.map((b) => {
                        const chip = getBallChip(b);
                        return (
                          <span
                            key={b.seq}
                            className="min-w-[1.5rem] h-6 px-1 rounded-full inline-flex items-center justify-center text-[10px] font-bold tabular-nums border"
                            style={{ backgroundColor: chip.bg, color: chip.fg, borderColor: chip.border }}
                          >
                            {chip.label}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Crease & Action Footer */}
              <div
                className="px-4 sm:px-5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {activeBatters.map((b) => (
                    <span key={b.name}>
                      <strong>{b.name}</strong> {b.runs}
                      <span style={{ color: 'var(--text-muted)' }}> ({b.balls})</span>
                    </span>
                  ))}
                  {currentBowler && (
                    <span style={{ color: 'var(--text-muted)' }}>
                      · <strong style={{ color: 'var(--text)' }}>{currentBowler.name}</strong> {currentBowler.wickets}/{currentBowler.runs}
                    </span>
                  )}
                </div>
                <Link
                  to={`/match/${featuredId}`}
                  className="font-bold shrink-0"
                  style={{ color: 'var(--brand)' }}
                >
                  Full Coverage →
                </Link>
              </div>
            </section>

            {/* Match Leaders: Top Batters & Top Bowlers (100% live from current cycle) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <section className="panel overflow-hidden" aria-label="Top batters this cycle">
                <div
                  className="px-4 py-2.5 border-b flex items-center justify-between"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
                >
                  <h2 className="text-xs font-bold uppercase tracking-wider">Top Batters</h2>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Cycle {scoreboard.cycle}</span>
                </div>
                {allBatters.length === 0 ? (
                  <p className="p-4 text-xs" style={{ color: 'var(--text-muted)' }}>No batting figures yet.</p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="border-b text-[10px] uppercase tracking-wider" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                        <th className="py-2 pl-4 pr-2 font-semibold">Batter</th>
                        <th className="py-2 px-2 text-right font-semibold">R</th>
                        <th className="py-2 px-2 text-right font-semibold">B</th>
                        <th className="py-2 pl-2 pr-4 text-right font-semibold">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                      {allBatters.map((b) => {
                        const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(0) : '0';
                        return (
                          <tr key={b.name}>
                            <td className="py-2 pl-4 pr-2 font-semibold truncate max-w-[140px]">
                              {b.name}
                              {!b.out && <span style={{ color: 'var(--brand)' }}>*</span>}
                            </td>
                            <td className="py-2 px-2 text-right font-bold">{b.runs}</td>
                            <td className="py-2 px-2 text-right" style={{ color: 'var(--text-muted)' }}>{b.balls}</td>
                            <td className="py-2 pl-2 pr-4 text-right" style={{ color: 'var(--text-muted)' }}>{sr}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>

              <section className="panel overflow-hidden" aria-label="Top bowlers this cycle">
                <div
                  className="px-4 py-2.5 border-b flex items-center justify-between"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
                >
                  <h2 className="text-xs font-bold uppercase tracking-wider">Top Bowlers</h2>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Cycle {scoreboard.cycle}</span>
                </div>
                {allBowlers.length === 0 ? (
                  <p className="p-4 text-xs" style={{ color: 'var(--text-muted)' }}>No bowling figures yet.</p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="border-b text-[10px] uppercase tracking-wider" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                        <th className="py-2 pl-4 pr-2 font-semibold">Bowler</th>
                        <th className="py-2 px-2 text-right font-semibold">O</th>
                        <th className="py-2 px-2 text-right font-semibold">W/R</th>
                        <th className="py-2 pl-2 pr-4 text-right font-semibold">Econ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                      {allBowlers.map((bw) => (
                        <tr key={bw.name}>
                          <td className="py-2 pl-4 pr-2 font-semibold truncate max-w-[140px]">{bw.name}</td>
                          <td className="py-2 px-2 text-right" style={{ color: 'var(--text-muted)' }}>{bw.overs}</td>
                          <td className="py-2 px-2 text-right font-bold">
                            <span style={{ color: bw.wickets > 0 ? 'var(--brand)' : 'var(--text)' }}>{bw.wickets}</span>/{bw.runs}
                          </td>
                          <td className="py-2 pl-2 pr-4 text-right" style={{ color: 'var(--text-muted)' }}>{bw.economy.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>

            {/* Latest Ball-by-Ball Commentary Preview */}
            <section className="panel overflow-hidden" aria-label="Latest commentary">
              <div
                className="px-4 py-2.5 border-b flex items-center justify-between"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
              >
                <h2 className="text-xs font-bold uppercase tracking-wider">Latest Commentary</h2>
                <Link to={`/match/${featuredId}`} className="text-xs font-semibold" style={{ color: 'var(--brand)' }}>
                  View all →
                </Link>
              </div>
              {latestBalls.length === 0 ? (
                <p className="p-5 text-xs text-center" style={{ color: 'var(--text-muted)' }}>
                  Waiting for deliveries…
                </p>
              ) : (
                <ol className="divide-y list-none m-0 p-0" style={{ borderColor: 'var(--border)' }}>
                  {latestBalls.map((ball, idx) => {
                    const chip = getBallChip(ball);
                    return (
                      <li key={ball.seq} className={`px-4 py-3 flex items-start gap-3 ${idx === 0 ? 'ball-enter' : ''}`}>
                        <span className="text-xs font-bold tabular-nums w-8 pt-0.5 shrink-0" style={{ color: 'var(--text-muted)' }}>
                          {ball.over}.{ball.ball}
                        </span>
                        <span
                          className="min-w-[1.6rem] h-5.5 px-1.5 rounded inline-flex items-center justify-center text-[11px] font-bold tabular-nums border shrink-0"
                          style={{ backgroundColor: chip.bg, color: chip.fg, borderColor: chip.border }}
                        >
                          {chip.label}
                        </span>
                        <div className="min-w-0 flex-1 text-xs sm:text-sm leading-snug">
                          <span className="font-semibold" style={{ color: 'var(--text)' }}>
                            {ball.bowler} to {ball.batter}:
                          </span>{' '}
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {ball.commentary || `${ball.runs} run${ball.runs === 1 ? '' : 's'}.`}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>

          {/* Right Interactive Sidebar */}
          <aside className="lg:col-span-4 space-y-4">
            <PredictionsPanel
              matchId={featuredId}
              openOver={scoreboard.openOver}
              innings={scoreboard.innings}
              cycle={scoreboard.cycle}
              leaderboardTrigger={leaderboardTrigger}
            />

            <LeaderboardPanel
              leaderboard={leaderboard}
              loading={lbLoading}
              error=""
              lastScoredOver={lastScoredOver}
            />

            <section className="panel overflow-hidden" aria-label="Live fan chatter preview">
              <div
                className="px-4 py-2.5 border-b flex items-center justify-between"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
              >
                <h2 className="text-xs font-bold uppercase tracking-wider">Fan Pulse</h2>
                <Link to={`/match/${featuredId}`} className="text-xs font-semibold" style={{ color: 'var(--brand)' }}>
                  Join Chat →
                </Link>
              </div>
              <div className="p-4">
                {chatLoading ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Loading…</p>
                ) : recentChat.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    No messages yet — head into Match Centre to start the conversation.
                  </p>
                ) : (
                  <ul className="space-y-2 list-none m-0 p-0 text-xs">
                    {recentChat.slice(-4).map((m) => (
                      <li key={m.id} className="leading-snug break-words">
                        <strong className="mr-1.5" style={{ color: 'var(--text)' }}>{m.userName}</strong>
                        <span style={{ color: 'var(--text-secondary)' }}>{m.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
