import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AskPanel } from '../components/AskPanel.jsx';
import { BallFeed } from '../components/BallFeed.jsx';
import { ChatPanel } from '../components/ChatPanel.jsx';
import { FanPollCard } from '../components/FanPollCard.jsx';
import { LeaderboardPanel } from '../components/LeaderboardPanel.jsx';
import { MomentumChart } from '../components/MomentumChart.jsx';
import { PredictionsPanel } from '../components/PredictionsPanel.jsx';
import { FullScorecard, ScoreboardCard } from '../components/ScoreboardCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useMatchSocket } from '../hooks/useMatchSocket.js';
import { apiFetch } from '../services/api.js';
import { computeClientScoreboard } from '../services/scoreboard.js';
import { playBallSound, playPointsSound } from '../utils/sound.js';

const DESKTOP_TABS = [
  { id: 'commentary', label: 'Commentary' },
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'ask', label: 'Ask Stats' },
];

const MOBILE_TABS = [
  { id: 'commentary', label: 'Commentary' },
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'predict', label: 'Predict' },
  { id: 'chat', label: 'Chat' },
  { id: 'ask', label: 'Ask' },
];

const SPEED_OPTIONS = [
  { label: '0.5s', ms: 500 },
  { label: '1s', ms: 1000 },
  { label: '2.5s', ms: 2500 },
];

export function MatchPage() {
  const { id: matchId = 'demo' } = useParams();
  const { user } = useAuth();

  const [matchMeta, setMatchMeta] = useState(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState('');

  const [chatMessages, setChatMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(true);
  const [chatError, setChatError] = useState('');

  const [leaderboard, setLeaderboard] = useState([]);
  const [lbLoading, setLbLoading] = useState(true);
  const [lbError, setLbError] = useState('');
  const [lastScoredOver, setLastScoredOver] = useState(null);
  const [leaderboardTrigger, setLeaderboardTrigger] = useState(0);

  const [poll, setPoll] = useState(null);
  const [viewerCount, setViewerCount] = useState(0);
  const [simStatus, setSimStatus] = useState({ running: true, intervalMs: 2500 });

  const [userPredictions, setUserPredictions] = useState([]);
  const [inningsSummary, setInningsSummary] = useState(null);
  const [desktopTab, setDesktopTab] = useState('commentary');
  const [rightTab, setRightTab] = useState('chat'); // 'chat' | 'standings'
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [mobileTab, setMobileTab] = useState('commentary');
  const [simulating, setSimulating] = useState(false);

  const rightTabRef = useRef(rightTab);
  rightTabRef.current = rightTab;

  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem('krikbuzz_sound') === 'true';
    } catch {
      return false;
    }
  });
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('krikbuzz_sound', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const notificationsSupported = typeof window !== 'undefined' && 'Notification' in window;
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => {
    try {
      return localStorage.getItem('krikbuzz_wicket_alerts') === 'true';
    } catch {
      return false;
    }
  });

  const handleWicketNotification = useCallback(
    (ball) => {
      if (!notificationsEnabled || !notificationsSupported) return;
      if (Notification.permission !== 'granted') return;
      const title = `WICKET! ${ball.batter} OUT`;
      const body = `${ball.bowler} strikes on ${ball.over}.${ball.ball}`;
      if (navigator.serviceWorker?.ready) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(title, { body, tag: `wicket-${ball.seq}` }))
          .catch(() => new Notification(title, { body }));
      } else {
        new Notification(title, { body });
      }
    },
    [notificationsEnabled, notificationsSupported]
  );

  const toggleNotifications = useCallback(async () => {
    if (!notificationsSupported) return;
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      localStorage.setItem('krikbuzz_wicket_alerts', 'false');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setNotificationsEnabled(true);
      localStorage.setItem('krikbuzz_wicket_alerts', 'true');
    }
  }, [notificationsEnabled, notificationsSupported]);

  const handleChatMessage = useCallback((msg) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      if (rightTabRef.current !== 'chat') {
        setUnreadChatCount((c) => Math.min(99, c + 1));
      }
      return [...prev, msg].slice(-100);
    });
  }, []);

  const handleLeaderboardEvent = useCallback((evt) => {
    if (Array.isArray(evt.leaderboard)) {
      setLeaderboard(evt.leaderboard);
    }
    setLastScoredOver({
      over: evt.over,
      actualRuns: evt.actualRuns,
      actualBucket: evt.actualBucket,
    });
    setLeaderboardTrigger((n) => n + 1);
    if (soundEnabledRef.current) {
      playPointsSound(10);
    }
  }, []);

  const handleSummaryEvent = useCallback((evt) => {
    setInningsSummary(evt);
  }, []);

  const handlePollEvent = useCallback((evt) => {
    setPoll((prev) => ({
      ...evt,
      userVote: prev && prev.cycle === evt.cycle ? prev.userVote : null,
    }));
  }, []);

  const handleSimStatusEvent = useCallback((evt) => {
    setSimStatus({ running: Boolean(evt.running), intervalMs: Number(evt.intervalMs || 2500) });
  }, []);

  const { balls, status } = useMatchSocket(matchId, {
    onChat: handleChatMessage,
    onLeaderboard: handleLeaderboardEvent,
    onSummary: handleSummaryEvent,
    onWicket: handleWicketNotification,
    onPoll: handlePollEvent,
    onSimStatus: handleSimStatusEvent,
  });

  const lastSoundSeqRef = useRef(0);
  useEffect(() => {
    if (balls.length === 0) return;
    const latest = balls[balls.length - 1];
    if (lastSoundSeqRef.current === 0) {
      lastSoundSeqRef.current = latest.seq;
      return;
    }
    if (latest.seq > lastSoundSeqRef.current) {
      lastSoundSeqRef.current = latest.seq;
      if (soundEnabled && Date.now() - Date.parse(latest.createdAt) < 6000) {
        playBallSound(latest);
      }
    }
  }, [balls, soundEnabled]);

  useEffect(() => {
    let active = true;
    setMetaLoading(true);
    setChatLoading(true);
    setLbLoading(true);

    const voterId = (() => {
      try {
        return localStorage.getItem('krikbuzz_voter_id') || '';
      } catch {
        return '';
      }
    })();

    apiFetch(`/api/matches/${matchId}`)
      .then((data) => {
        if (active) {
          setMatchMeta(data);
          setMetaError('');
        }
      })
      .catch((err) => {
        if (active) setMetaError(err.message);
      })
      .finally(() => {
        if (active) setMetaLoading(false);
      });

    apiFetch(`/api/matches/${matchId}/chat`)
      .then((data) => {
        if (active) {
          setChatMessages(data.messages || []);
          setChatError('');
        }
      })
      .catch((err) => {
        if (active) setChatError(err.message);
      })
      .finally(() => {
        if (active) setChatLoading(false);
      });

    apiFetch(`/api/matches/${matchId}/leaderboard`)
      .then((data) => {
        if (active) {
          setLeaderboard(data.leaderboard || []);
          setLbError('');
        }
      })
      .catch((err) => {
        if (active) setLbError(err.message);
      })
      .finally(() => {
        if (active) setLbLoading(false);
      });

    apiFetch(`/api/matches/${matchId}/poll?voterId=${encodeURIComponent(voterId)}`)
      .then((data) => {
        if (active) setPoll(data);
      })
      .catch(() => {});

    const fetchStats = () =>
      apiFetch(`/api/matches/${matchId}/stats`)
        .then((data) => {
          if (active) {
            setViewerCount(data.viewerCount || 0);
            setSimStatus({ running: Boolean(data.running), intervalMs: data.intervalMs || 2500 });
          }
        })
        .catch(() => {});

    fetchStats();
    const statsTimer = setInterval(fetchStats, 10_000);

    return () => {
      active = false;
      clearInterval(statsTimer);
    };
  }, [matchId]);

  const scoreboard = useMemo(() => {
    const teams = matchMeta?.teams || ['India', 'Australia'];
    if (balls.length > 0) {
      return computeClientScoreboard(balls, teams, matchMeta?.cycle || 1);
    }
    if (matchMeta?.scoreboard) {
      return { ...matchMeta.scoreboard, cycleBalls: [] };
    }
    return null;
  }, [balls, matchMeta]);

  // Refresh poll whenever a new cycle begins
  const activeCycle = scoreboard?.cycle;
  useEffect(() => {
    if (!activeCycle) return;
    if (poll && poll.cycle === activeCycle) return;
    const voterId = (() => {
      try {
        return localStorage.getItem('krikbuzz_voter_id') || '';
      } catch {
        return '';
      }
    })();
    apiFetch(`/api/matches/${matchId}/poll?voterId=${encodeURIComponent(voterId)}`)
      .then((data) => setPoll(data))
      .catch(() => {});
  }, [matchId, activeCycle, poll]);

  const currentOverStats = useMemo(() => {
    if (!scoreboard || !scoreboard.cycleBalls?.length) return null;
    const innBalls = scoreboard.cycleBalls.filter((b) => b.innings === scoreboard.innings);
    if (innBalls.length === 0) return null;
    const activeOver = innBalls[innBalls.length - 1].over;
    const overBalls = innBalls.filter((b) => b.over === activeOver);
    return {
      over: activeOver,
      runs: overBalls.reduce((sum, b) => sum + b.runs, 0),
      legalBalls: overBalls.filter((b) => b.legal).length,
    };
  }, [scoreboard]);

  const predictedOversForCurrentInnings = useMemo(() => {
    if (!scoreboard) return [];
    return userPredictions
      .filter((p) => p.cycle === scoreboard.cycle && p.innings === scoreboard.innings)
      .map((p) => p.over);
  }, [userPredictions, scoreboard]);

  async function triggerSimulate(count) {
    setSimulating(true);
    try {
      await apiFetch(`/api/matches/${matchId}/simulate`, {
        method: 'POST',
        body: { count },
      });
    } catch {
      // ignore
    } finally {
      setSimulating(false);
    }
  }

  async function updateControls(body) {
    setSimulating(true);
    try {
      const res = await apiFetch(`/api/matches/${matchId}/controls`, {
        method: 'POST',
        body,
      });
      setSimStatus({ running: Boolean(res.running), intervalMs: res.intervalMs });
    } catch {
      // ignore
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="space-y-4">
      {(status === 'reconnecting' || status === 'offline') && (
        <div
          role="status"
          aria-live="assertive"
          className="px-4 py-2.5 rounded border text-xs sm:text-sm font-semibold"
          style={{
            backgroundColor: 'var(--warning-soft)',
            borderColor: 'var(--warning)',
            color: 'var(--warning)',
          }}
        >
          {status === 'offline'
            ? 'You are offline — showing saved scorecard. Reconnect to resume live balls.'
            : 'Reconnecting to live stream… missed balls will catch up automatically.'}
        </div>
      )}

      {/* Admin Live Demo Controls Bar */}
      {user?.role === 'admin' && (
        <div
          className="panel px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ backgroundColor: 'var(--surface-subtle)' }}
        >
          <span className="font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Admin · {simStatus.running ? `Running (${simStatus.intervalMs}ms)` : 'Paused'}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={simulating}
              onClick={() => updateControls({ action: simStatus.running ? 'pause' : 'resume' })}
              className="px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface)', color: 'var(--text)' }}
            >
              {simStatus.running ? 'Pause' : 'Resume'}
            </button>
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt.ms}
                type="button"
                disabled={simulating}
                onClick={() => updateControls({ intervalMs: opt.ms })}
                className="px-2 py-1 rounded text-xs font-semibold border cursor-pointer disabled:opacity-50"
                style={{
                  borderColor: simStatus.intervalMs === opt.ms ? 'var(--ink)' : 'var(--border)',
                  backgroundColor: simStatus.intervalMs === opt.ms ? 'var(--ink)' : 'var(--surface)',
                  color: simStatus.intervalMs === opt.ms ? 'var(--ink-text)' : 'var(--text-secondary)',
                }}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              disabled={simulating}
              onClick={() => triggerSimulate(1)}
              className="btn-ink px-2.5 py-1 rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              +1 Ball
            </button>
            <button
              type="button"
              disabled={simulating}
              onClick={() => triggerSimulate(6)}
              className="px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface)', color: 'var(--text)' }}
            >
              +6 Balls
            </button>
          </div>
        </div>
      )}

      <ScoreboardCard
        scoreboard={scoreboard}
        loading={metaLoading && balls.length === 0}
        error={metaError}
        socketStatus={status}
        viewerCount={viewerCount}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={toggleNotifications}
        notificationsSupported={notificationsSupported}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
      />

      {inningsSummary && (
        <section
          className="panel p-4 border-l-4"
          style={{ borderLeftColor: 'var(--brand)' }}
          aria-label="Innings summary highlights"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand)' }}>
              Innings {inningsSummary.innings} Summary · Cycle {inningsSummary.cycle}
            </h2>
            <button
              type="button"
              onClick={() => setInningsSummary(null)}
              className="text-xs underline cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              Dismiss
            </button>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {(inningsSummary.highlights || []).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Mobile underline tabs */}
      <div
        className="flex border-b overflow-x-auto kb-scroll lg:hidden"
        style={{ borderColor: 'var(--border)' }}
        role="tablist"
        aria-label="Match sections"
      >
        {MOBILE_TABS.map((tab) => {
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobileTab(tab.id)}
              className="px-3.5 py-2.5 text-xs font-bold border-b-2 shrink-0 cursor-pointer transition-colors"
              style={{
                borderColor: active ? 'var(--brand)' : 'transparent',
                color: active ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main 8/4 Editorial Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          {scoreboard && (
            <div className={mobileTab === 'commentary' ? 'block' : 'hidden lg:block'}>
              <MomentumChart
                balls={scoreboard.cycleBalls || []}
                innings={scoreboard.innings}
                teams={scoreboard.teams}
                battingTeam={scoreboard.battingTeam}
                predictedOvers={predictedOversForCurrentInnings}
              />
            </div>
          )}

          <div
            className="hidden lg:flex border-b gap-5"
            style={{ borderColor: 'var(--border)' }}
            role="tablist"
            aria-label="Match coverage"
          >
            {DESKTOP_TABS.map((tab) => {
              const active = desktopTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDesktopTab(tab.id)}
                  className="pb-2.5 text-sm font-bold border-b-2 transition-colors cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--brand)' : 'transparent',
                    color: active ? 'var(--text)' : 'var(--text-muted)',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className={mobileTab === 'commentary' ? (desktopTab === 'commentary' ? 'block' : 'block lg:hidden') : desktopTab === 'commentary' ? 'hidden lg:block' : 'hidden'}>
            <BallFeed
              balls={scoreboard?.cycleBalls || []}
              loading={metaLoading && balls.length === 0}
            />
          </div>

          <div className={mobileTab === 'scorecard' ? (desktopTab === 'scorecard' ? 'block' : 'block lg:hidden') : desktopTab === 'scorecard' ? 'hidden lg:block' : 'hidden'}>
            <FullScorecard scoreboard={scoreboard} />
          </div>

          <div className={mobileTab === 'ask' ? (desktopTab === 'ask' ? 'block' : 'block lg:hidden') : desktopTab === 'ask' ? 'hidden lg:block' : 'hidden'}>
            <AskPanel matchId={matchId} />
          </div>
        </div>

        <aside className="lg:col-span-4 space-y-4">
          {/* Over Predictor stays visible on desktop & under Predict tab on mobile */}
          <div className={mobileTab === 'predict' ? 'block' : 'hidden lg:block'}>
            <PredictionsPanel
              matchId={matchId}
              openOver={scoreboard?.openOver}
              innings={scoreboard?.innings || 1}
              cycle={scoreboard?.cycle || 1}
              leaderboardTrigger={leaderboardTrigger}
              currentOverStats={currentOverStats}
              onPredictionsChange={setUserPredictions}
            />
          </div>

          {/* Desktop tabbed Live Arena: Fan Chat right above the fold beside Commentary! */}
          <div className="hidden lg:block panel overflow-hidden">
            <div
              className="flex border-b"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
              role="tablist"
              aria-label="Fan arena"
            >
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'chat'}
                onClick={() => {
                  setRightTab('chat');
                  setUnreadChatCount(0);
                }}
                className="flex-1 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                style={{
                  borderColor: rightTab === 'chat' ? 'var(--brand)' : 'transparent',
                  color: rightTab === 'chat' ? 'var(--text)' : 'var(--text-muted)',
                }}
              >
                <span>Fan Chat</span>
                {unreadChatCount > 0 && rightTab !== 'chat' && (
                  <span
                    className="px-1.5 py-0.2 rounded-full text-[10px] font-bold text-white tabular-nums"
                    style={{ backgroundColor: 'var(--brand)' }}
                  >
                    {unreadChatCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'standings'}
                onClick={() => setRightTab('standings')}
                className="flex-1 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 cursor-pointer transition-colors"
                style={{
                  borderColor: rightTab === 'standings' ? 'var(--brand)' : 'transparent',
                  color: rightTab === 'standings' ? 'var(--text)' : 'var(--text-muted)',
                }}
              >
                Poll &amp; Board
              </button>
            </div>

            {rightTab === 'chat' ? (
              <ChatPanel
                matchId={matchId}
                messages={chatMessages}
                loading={chatLoading}
                error={chatError}
                recentBalls={scoreboard?.cycleBalls || []}
                teams={scoreboard?.teams || ['India', 'Australia']}
                userTeamLabel={
                  poll?.userVote
                    ? poll.options?.find((o) => o.id === poll.userVote)?.label || null
                    : null
                }
                embedded
              />
            ) : (
              <div className="p-3 space-y-3" style={{ backgroundColor: 'var(--surface-subtle)' }}>
                <FanPollCard matchId={matchId} poll={poll} onPollUpdate={setPoll} />
                <LeaderboardPanel
                  leaderboard={leaderboard}
                  loading={lbLoading}
                  error={lbError}
                  lastScoredOver={lastScoredOver}
                />
              </div>
            )}
          </div>

          {/* Mobile panels */}
          <div className={mobileTab === 'predict' ? 'space-y-4 lg:hidden' : 'hidden'}>
            <FanPollCard matchId={matchId} poll={poll} onPollUpdate={setPoll} />
            <LeaderboardPanel
              leaderboard={leaderboard}
              loading={lbLoading}
              error={lbError}
              lastScoredOver={lastScoredOver}
            />
          </div>

          <div className={mobileTab === 'chat' ? 'block lg:hidden' : 'hidden'}>
            <ChatPanel
              matchId={matchId}
              messages={chatMessages}
              loading={chatLoading}
              error={chatError}
              recentBalls={scoreboard?.cycleBalls || []}
              teams={scoreboard?.teams || ['India', 'Australia']}
              userTeamLabel={
                poll?.userVote
                  ? poll.options?.find((o) => o.id === poll.userVote)?.label || null
                  : null
              }
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
