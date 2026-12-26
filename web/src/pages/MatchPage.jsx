import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AskPanel } from '../components/AskPanel.jsx';
import { BallFeed } from '../components/BallFeed.jsx';
import { ChatPanel } from '../components/ChatPanel.jsx';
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

  const [userPredictions, setUserPredictions] = useState([]);
  const [inningsSummary, setInningsSummary] = useState(null);
  const [desktopTab, setDesktopTab] = useState('commentary');
  const [mobileTab, setMobileTab] = useState('commentary');
  const [simulating, setSimulating] = useState(false);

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

  const { balls, status } = useMatchSocket(matchId, {
    onChat: handleChatMessage,
    onLeaderboard: handleLeaderboardEvent,
    onSummary: handleSummaryEvent,
    onWicket: handleWicketNotification,
  });

  // Play optional subtle sound cue on live boundaries/wickets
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

    return () => {
      active = false;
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

      {user?.role === 'admin' && (
        <div
          className="panel px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ backgroundColor: 'var(--surface-subtle)' }}
        >
          <span className="font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Admin Controls
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={simulating}
              onClick={() => triggerSimulate(1)}
              className="btn-ink px-3 py-1 rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              +1 Ball
            </button>
            <button
              type="button"
              disabled={simulating}
              onClick={() => triggerSimulate(6)}
              className="px-3 py-1 rounded text-xs font-semibold border cursor-pointer disabled:opacity-50"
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

      {/* Mobile underline navigation */}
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
          {/* Interactive Over-by-Over Manhattan Momentum Chart */}
          {scoreboard && (
            <MomentumChart
              balls={scoreboard.cycleBalls || []}
              innings={scoreboard.innings}
              battingTeam={scoreboard.battingTeam}
              predictedOvers={predictedOversForCurrentInnings}
            />
          )}

          {/* Desktop underline tabs */}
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
          <div className={mobileTab === 'predict' ? 'space-y-4' : 'hidden lg:block lg:space-y-4'}>
            <PredictionsPanel
              matchId={matchId}
              openOver={scoreboard?.openOver}
              innings={scoreboard?.innings || 1}
              cycle={scoreboard?.cycle || 1}
              leaderboardTrigger={leaderboardTrigger}
              currentOverStats={currentOverStats}
              onPredictionsChange={setUserPredictions}
            />
            <LeaderboardPanel
              leaderboard={leaderboard}
              loading={lbLoading}
              error={lbError}
              lastScoredOver={lastScoredOver}
            />
          </div>

          <div className={mobileTab === 'chat' ? 'block' : 'hidden lg:block'}>
            <ChatPanel
              matchId={matchId}
              messages={chatMessages}
              loading={chatLoading}
              error={chatError}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
