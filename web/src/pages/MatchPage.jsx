import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AskPanel } from '../components/AskPanel.jsx';
import { BallFeed } from '../components/BallFeed.jsx';
import { ChatPanel } from '../components/ChatPanel.jsx';
import { LeaderboardPanel } from '../components/LeaderboardPanel.jsx';
import { PredictionsPanel } from '../components/PredictionsPanel.jsx';
import { ScoreboardCard } from '../components/ScoreboardCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useMatchSocket } from '../hooks/useMatchSocket.js';
import { apiFetch } from '../services/api.js';
import { computeClientScoreboard } from '../services/scoreboard.js';

const MOBILE_TABS = [
  { id: 'commentary', label: 'Commentary' },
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

  // Load match metadata, initial chat, and leaderboard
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
    <div className="space-y-4">
      {/* Reconnecting / Offline status banner */}
      {(status === 'reconnecting' || status === 'offline') && (
        <div
          role="status"
          aria-live="assertive"
          className="px-4 py-2.5 rounded-lg border text-sm font-semibold flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--warning-soft)',
            borderColor: 'var(--warning)',
            color: 'var(--warning)',
          }}
        >
          <span>
            {status === 'offline'
              ? 'You are offline — showing cached scorecard. Reconnect to resume live balls.'
              : 'Reconnecting to live feed... missed balls will replay automatically.'}
          </span>
        </div>
      )}

      {/* Admin quick controls */}
      {user?.role === 'admin' && (
        <div
          className="card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ backgroundColor: 'var(--surface-muted)' }}
        >
          <span className="font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            Admin Simulator Controls
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={simulating}
              onClick={() => triggerSimulate(1)}
              className="px-3 py-1 rounded font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              +1 Ball
            </button>
            <button
              type="button"
              disabled={simulating}
              onClick={() => triggerSimulate(6)}
              className="px-3 py-1 rounded font-semibold border cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text)' }}
            >
              +1 Over (6 balls)
            </button>
          </div>
        </div>
      )}

      {/* Scoreboard Hero */}
      <ScoreboardCard
        scoreboard={scoreboard}
        loading={metaLoading && balls.length === 0}
        error={metaError}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={toggleNotifications}
        notificationsSupported={notificationsSupported}
      />

      {/* Innings Summary Highlight Banner (Phase 10 G2) */}
      {inningsSummary && (
        <section
          className="card p-4 border-l-4"
          style={{ borderLeftColor: 'var(--accent)' }}
          aria-label="Innings summary highlights"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              Innings {inningsSummary.innings} Summary (Cycle #{inningsSummary.cycle})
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
          <ul className="list-disc pl-5 space-y-1 text-sm">
            {(inningsSummary.highlights || []).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Mobile tab bar */}
      <div
        className="grid grid-cols-4 gap-1 p-1 rounded-xl border lg:hidden"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        role="tablist"
        aria-label="Match centre sections"
      >
        {MOBILE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mobileTab === tab.id}
            onClick={() => setMobileTab(tab.id)}
            className="py-2 rounded-lg text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: mobileTab === tab.id ? 'var(--accent)' : 'transparent',
              color: mobileTab === tab.id ? '#ffffff' : 'var(--text-muted)',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Content Grid: Mobile tabbed, Desktop 2-column */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left column: Ball-by-ball feed + Ask */}
        <div className="lg:col-span-7 space-y-4">
          <div className={mobileTab === 'commentary' ? 'block' : 'hidden lg:block'}>
            <BallFeed
              balls={scoreboard?.cycleBalls || []}
              loading={metaLoading && balls.length === 0}
            />
          </div>
          <div className={mobileTab === 'ask' ? 'block' : 'hidden lg:block'}>
            <AskPanel matchId={matchId} />
          </div>
        </div>

        {/* Right column: Predictions, Leaderboard, Chat */}
        <div className="lg:col-span-5 space-y-4">
          <div className={mobileTab === 'predict' ? 'space-y-4' : 'hidden lg:block lg:space-y-4'}>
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
