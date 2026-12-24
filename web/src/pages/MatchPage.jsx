import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AskPanel } from '../components/AskPanel.jsx';
import { BallFeed } from '../components/BallFeed.jsx';
import { ChatPanel } from '../components/ChatPanel.jsx';
import { BoltIcon, SparkleIcon } from '../components/Icons.jsx';
import { LeaderboardPanel } from '../components/LeaderboardPanel.jsx';
import { PredictionsPanel } from '../components/PredictionsPanel.jsx';
import { FullScorecard, ScoreboardCard } from '../components/ScoreboardCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useMatchSocket } from '../hooks/useMatchSocket.js';
import { apiFetch } from '../services/api.js';
import { computeClientScoreboard } from '../services/scoreboard.js';

const DESKTOP_LEFT_TABS = [
  { id: 'commentary', label: 'Commentary' },
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'ask', label: 'Ask AI' },
];

const MOBILE_TABS = [
  { id: 'commentary', label: 'Live' },
  { id: 'scorecard', label: 'Card' },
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

  const [inningsSummary, setInningsSummary] = useState(null);
  const [desktopTab, setDesktopTab] = useState('commentary');
  const [mobileTab, setMobileTab] = useState('commentary');
  const [simulating, setSimulating] = useState(false);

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
      const body = `${ball.bowler} strikes on ${ball.over}.${ball.ball}!`;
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
    <div className="space-y-5">
      {/* Reconnecting / Offline banner */}
      {(status === 'reconnecting' || status === 'offline') && (
        <div
          role="status"
          aria-live="assertive"
          className="px-4 py-3 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--warning-soft)',
            borderColor: 'var(--warning)',
            color: 'var(--warning)',
          }}
        >
          <span>
            {status === 'offline'
              ? 'Offline mode — viewing cached scorecard. Reconnect to resume live balls.'
              : 'Reconnecting to live stream… any missed balls will replay automatically.'}
          </span>
        </div>
      )}

      {/* Admin quick controls */}
      {user?.role === 'admin' && (
        <div
          className="kb-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ backgroundColor: 'var(--surface-elevated)' }}
        >
          <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            <BoltIcon className="w-3.5 h-3.5" />
            Admin Simulator Controls
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={simulating}
              onClick={() => triggerSimulate(1)}
              className="px-3 py-1.5 rounded-lg font-bold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              +1 Ball
            </button>
            <button
              type="button"
              disabled={simulating}
              onClick={() => triggerSimulate(6)}
              className="px-3 py-1.5 rounded-lg font-bold border cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text)' }}
            >
              +1 Over (6 balls)
            </button>
          </div>
        </div>
      )}

      {/* Broadcast Hero Scoreboard */}
      <ScoreboardCard
        scoreboard={scoreboard}
        loading={metaLoading && balls.length === 0}
        error={metaError}
        socketStatus={status}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={toggleNotifications}
        notificationsSupported={notificationsSupported}
      />

      {/* Innings Summary Highlight Banner */}
      {inningsSummary && (
        <section
          className="kb-card p-4 sm:p-5 border-l-4"
          style={{ borderLeftColor: 'var(--accent)' }}
          aria-label="Innings summary highlights"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
              <SparkleIcon className="w-4 h-4" />
              Innings {inningsSummary.innings} Summary (Cycle #{inningsSummary.cycle})
            </h2>
            <button
              type="button"
              onClick={() => setInningsSummary(null)}
              className="text-xs font-semibold underline cursor-pointer"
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

      {/* Mobile segmented tab bar */}
      <div
        className="grid grid-cols-5 gap-1 p-1 rounded-2xl border lg:hidden"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        role="tablist"
        aria-label="Match centre sections"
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
              className="py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'transparent',
                color: active ? '#ffffff' : 'var(--text-muted)',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Content Layout: 7/5 split on Desktop, clean tabs on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left main stage */}
        <div className="lg:col-span-7 space-y-4">
          {/* Desktop switcher bar keeps Commentary immediately above the fold */}
          <div
            className="hidden lg:inline-flex p-1 rounded-2xl border gap-1"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            role="tablist"
            aria-label="Match view"
          >
            {DESKTOP_LEFT_TABS.map((tab) => {
              const active = desktopTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDesktopTab(tab.id)}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? '#ffffff' : 'var(--text-muted)',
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

        {/* Right interactive arena: Predictions, Leaderboard, Fan Chat */}
        <div className="lg:col-span-5 space-y-5">
          <div className={mobileTab === 'predict' ? 'space-y-5' : 'hidden lg:block lg:space-y-5'}>
            <PredictionsPanel
              matchId={matchId}
              openOver={scoreboard?.openOver}
              innings={scoreboard?.innings || 1}
              cycle={scoreboard?.cycle || 1}
              leaderboardTrigger={leaderboardTrigger}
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
        </div>
      </div>
    </div>
  );
}
