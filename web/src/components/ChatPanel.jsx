import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';
import { getTeamMeta, SendIcon } from './Icons.jsx';

const AVATAR_TONES = ['#c81e2b', '#1d4ed8', '#b45309', '#0f766e', '#6d28d9', '#374151'];

function getAvatarTone(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function getContextualPrompts(lastBall, teams = ['India', 'Australia']) {
  if (lastBall?.wicket) {
    return ['Huge wicket!', 'What a delivery!', `${lastBall.bowler.split(' ').pop()} on fire!`];
  }
  if (lastBall && !lastBall.extraType && lastBall.runs === 6) {
    return ['Into the stands!', 'Massive SIX!', `${lastBall.batter.split(' ').pop()}!!`];
  }
  if (lastBall && !lastBall.extraType && lastBall.runs === 4) {
    return ['Pure timing!', 'Cracking four!', 'Classy shot!'];
  }
  return [`Come on ${teams[0]}!`, `Come on ${teams[1]}!`, 'Tight over!', 'What a match!'];
}

export function ChatPanel({
  matchId,
  messages = [],
  loading,
  error,
  recentBalls = [],
  teams = ['India', 'Australia'],
  userTeamLabel = null,
  embedded = false,
}) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);

  const listRef = useRef(null);
  const inputRef = useRef(null);
  const nearBottomRef = useRef(true);

  // Smooth slow-mode countdown when user hits 5 msgs / 10s
  useEffect(() => {
    if (cooldownSec <= 0) return undefined;
    const t = setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownSec]);

  // Interleave major live moments (Wickets & Sixes) chronologically with fan chat
  const timeline = useMemo(() => {
    const items = messages.map((m) => ({
      kind: 'chat',
      key: `m-${m.id}`,
      ts: Date.parse(m.createdAt) || 0,
      data: m,
    }));

    if (messages.length > 0 && recentBalls.length > 0) {
      const oldestMsgTs = items[0].ts;
      const majorBalls = recentBalls
        .filter((b) => b.wicket || (!b.extraType && b.runs === 6))
        .slice(-6);

      for (const b of majorBalls) {
        const bTs = Date.parse(b.createdAt) || 0;
        if (bTs >= oldestMsgTs - 60_000) {
          items.push({
            kind: 'moment',
            key: `b-${b.seq}`,
            ts: bTs,
            data: b,
          });
        }
      }
      items.sort((a, b) => a.ts - b.ts);
    }

    return items;
  }, [messages, recentBalls]);

  function handleScroll() {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = distanceFromBottom < 48;
    nearBottomRef.current = isNear;
    if (isNear) setHasUnreadBelow(false);
  }

  function scrollToBottom() {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    nearBottomRef.current = true;
    setHasUnreadBelow(false);
  }

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (nearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    } else if (messages.length > 0) {
      setHasUnreadBelow(true);
    }
  }, [timeline.length, messages.length]);

  async function sendMessage(rawText) {
    const trimmed = rawText.trim();
    if (!trimmed || cooldownSec > 0) return;
    setSending(true);
    setSendError('');
    try {
      await apiFetch(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        body: { text: trimmed },
      });
      setText('');
      nearBottomRef.current = true;
    } catch (err) {
      if (err.status === 429) {
        const secs = Math.max(1, Math.ceil((err.data?.retryAfterMs || 4000) / 1000));
        setCooldownSec(secs);
        setSendError('');
      } else {
        setSendError(err.message);
      }
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    sendMessage(text);
  }

  function mentionUser(name) {
    if (!user) return;
    const tag = `@${name} `;
    setText((prev) => (prev.startsWith(tag) ? prev : `${tag}${prev}`));
    inputRef.current?.focus();
  }

  const lastBall = recentBalls.length > 0 ? recentBalls[recentBalls.length - 1] : null;
  const prompts = getContextualPrompts(lastBall, teams);
  const flairMeta = userTeamLabel ? getTeamMeta(userTeamLabel) : null;

  return (
    <section
      className={`${embedded ? '' : 'panel'} overflow-hidden flex flex-col`}
      aria-label="Live fan chat"
    >
      {!embedded && (
        <div
          className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider">Fan Chat</h2>
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              ({messages.length})
            </span>
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Moderated · 5/10s
          </span>
        </div>
      )}

      {/* Message stream */}
      <div className="relative">
        <div
          ref={listRef}
          onScroll={handleScroll}
          className="px-3.5 py-3 h-[370px] overflow-y-auto kb-scroll space-y-2"
          style={{ backgroundColor: 'var(--surface-subtle)' }}
          aria-live="polite"
        >
          {loading ? (
            <div className="space-y-2.5 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-11 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
              ))}
            </div>
          ) : error ? (
            <p role="alert" className="text-xs font-medium" style={{ color: 'var(--danger)' }}>
              {error}
            </p>
          ) : timeline.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Start the match thread
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                React to deliveries, cheer for your side, or click a quick prompt below.
              </p>
            </div>
          ) : (
            timeline.map((item, idx) => {
              if (item.kind === 'moment') {
                const b = item.data;
                const isWicket = b.wicket;
                return (
                  <div
                    key={item.key}
                    className="py-1.5 flex items-center gap-2 text-[11px] font-bold"
                    style={{ color: isWicket ? 'var(--wicket)' : 'var(--six)' }}
                  >
                    <span className="h-px flex-1" style={{ backgroundColor: 'var(--border)' }} />
                    <span className="shrink-0">
                      {b.over}.{b.ball} · {isWicket ? `WICKET! ${b.batter} out` : `SIX by ${b.batter}`}
                    </span>
                    <span className="h-px flex-1" style={{ backgroundColor: 'var(--border)' }} />
                  </div>
                );
              }

              const m = item.data;
              const prev = idx > 0 ? timeline[idx - 1] : null;
              const isGrouped =
                prev?.kind === 'chat' &&
                prev.data.userId === m.userId &&
                Math.abs(item.ts - prev.ts) < 60_000;
              const isMine = user && user.id === m.userId;

              return (
                <div
                  key={item.key}
                  className={`rounded px-2.5 ${isGrouped ? 'py-0.5 -mt-1.5' : 'py-2'} border transition-colors`}
                  style={{
                    backgroundColor: isMine ? 'var(--surface)' : 'transparent',
                    borderColor: isMine ? 'var(--border)' : 'transparent',
                  }}
                >
                  {!isGrouped && (
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                          style={{ backgroundColor: getAvatarTone(m.userName) }}
                        >
                          {(m.userName || '?').slice(0, 1).toUpperCase()}
                        </span>
                        <button
                          type="button"
                          onClick={() => mentionUser(m.userName)}
                          title={user ? `Reply to ${m.userName}` : undefined}
                          className="text-xs font-bold truncate cursor-pointer hover:underline text-left"
                          style={{ color: 'var(--text)' }}
                        >
                          {m.userName}
                        </button>
                        {isMine && flairMeta && (
                          <span
                            className="px-1 py-0.2 rounded-xs text-[9px] font-bold text-white shrink-0"
                            style={{ backgroundColor: flairMeta.bg }}
                          >
                            {flairMeta.code}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {formatTime(m.createdAt)}
                      </span>
                    </div>
                  )}

                  {/* Strictly rendered as plain JSX text node — NEVER HTML */}
                  <p
                    className={`text-[13px] leading-snug break-words ${isGrouped ? 'pl-7' : 'pl-7'}`}
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {m.text}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {/* Smart jump-to-latest pill when scrolled up */}
        {hasUnreadBelow && (
          <button
            type="button"
            onClick={scrollToBottom}
            className="btn-ink absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[11px] font-bold shadow cursor-pointer"
          >
            ↓ New messages
          </button>
        )}
      </div>

      {/* Compose Footer */}
      <div className="p-3 border-t space-y-2" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
        {user && (
          <div className="flex items-center gap-1.5 overflow-x-auto kb-scroll pb-0.5">
            {prompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending || cooldownSec > 0}
                onClick={() => sendMessage(prompt)}
                className="px-2.5 py-1 rounded text-[11px] font-medium border shrink-0 cursor-pointer transition-colors disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-secondary)',
                }}
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {sendError && (
          <p
            role="alert"
            className="text-xs font-medium px-2.5 py-1.5 rounded border"
            style={{ backgroundColor: 'var(--danger-soft)', borderColor: 'var(--brand-border)', color: 'var(--danger)' }}
          >
            {sendError}
          </p>
        )}

        {cooldownSec > 0 && (
          <p
            role="status"
            className="text-[11px] font-semibold px-2.5 py-1 rounded border"
            style={{ backgroundColor: 'var(--warning-soft)', borderColor: 'var(--warning)', color: 'var(--warning)' }}
          >
            Slow mode active (5 msgs / 10s) — you can post again in {cooldownSec}s.
          </p>
        )}

        {user ? (
          <form onSubmit={handleSubmit} className="space-y-1">
            <div className="flex gap-1.5">
              <label htmlFor="chat-input" className="sr-only">
                Send a fan chat message
              </label>
              <input
                ref={inputRef}
                id="chat-input"
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={300}
                placeholder="React to the match…"
                className="flex-1 min-w-0 px-3 py-2 rounded text-sm border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text)',
                }}
              />
              <button
                type="submit"
                disabled={sending || cooldownSec > 0 || !text.trim()}
                aria-label="Send chat message"
                className="btn-ink px-3 py-2 rounded text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 shrink-0 tabular-nums"
              >
                {cooldownSec > 0 ? (
                  <span>{cooldownSec}s</span>
                ) : (
                  <SendIcon className="w-4 h-4" />
                )}
              </button>
            </div>
            {text.length > 200 && (
              <div className="text-right text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {text.length}/300
              </div>
            )}
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>Log in to chat live with fans.</span>
            <Link to="/login" className="btn-ink px-3 py-1.5 rounded text-xs font-semibold">
              Log in
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
