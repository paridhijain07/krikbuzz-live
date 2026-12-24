import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';
import { ChatIcon, SendIcon } from './Icons.jsx';

const AVATAR_COLORS = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];

function getAvatarColor(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_COLORS.length;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function formatShortTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function ChatPanel({ matchId, messages, loading, error }) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const listRef = useRef(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    setSendError('');
    try {
      await apiFetch(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        body: { text: trimmed },
      });
      setText('');
    } catch (err) {
      setSendError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="kb-card overflow-hidden flex flex-col" aria-label="Live fan chat">
      <div
        className="px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <span
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center"
            style={{ backgroundColor: 'var(--four-soft)', color: 'var(--four)' }}
          >
            <ChatIcon className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold tracking-tight leading-none">Fan Chat</h2>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Live crowd • 5 msgs / 10s • Moderated
            </p>
          </div>
        </div>
        <span
          className="text-[11px] font-bold font-mono-num px-2 py-0.5 rounded-full"
          style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
        >
          {messages.length}
        </span>
      </div>

      <div
        ref={listRef}
        className="p-3.5 h-72 overflow-y-auto kb-scroll space-y-2.5"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
        aria-live="polite"
      >
        {loading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-11 rounded-xl" style={{ backgroundColor: 'var(--surface)' }} />
            ))}
          </div>
        ) : error ? (
          <p role="alert" className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              The stands are quiet
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Start the chant — messages stream live to every fan watching!
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user && user.id === m.userId;
            return (
              <div key={m.id} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[11px] font-extrabold text-white shrink-0 mt-0.5"
                  style={{ backgroundColor: getAvatarColor(m.userName) }}
                >
                  {(m.userName || '?').slice(0, 1).toUpperCase()}
                </span>
                <div
                  className="min-w-0 flex-1 rounded-2xl rounded-tl-sm px-3 py-2 border"
                  style={{
                    backgroundColor: isMine ? 'var(--accent-soft)' : 'var(--surface)',
                    borderColor: isMine ? 'var(--accent-border)' : 'var(--border)',
                  }}
                >
                  <div className="flex items-baseline justify-between gap-2 mb-0.5">
                    <span className="text-xs font-bold truncate" style={{ color: isMine ? 'var(--accent)' : 'var(--text)' }}>
                      {m.userName}
                    </span>
                    <span className="text-[10px] font-mono-num shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {formatShortTime(m.createdAt)}
                    </span>
                  </div>
                  {/* Strictly rendered as plain JSX text node — NEVER HTML */}
                  <p className="text-sm leading-snug break-words" style={{ color: 'var(--text-secondary)' }}>
                    {m.text}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="p-3.5 border-t" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
        {sendError && (
          <p
            role="alert"
            className="text-xs font-semibold px-3 py-2 rounded-xl mb-2.5"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            {sendError}
          </p>
        )}

        {user ? (
          <form onSubmit={handleSubmit} className="flex gap-2">
            <label htmlFor="chat-input" className="sr-only">
              Send a fan chat message
            </label>
            <input
              id="chat-input"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder="Drop a message in the stands..."
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl text-sm border"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="px-3.5 py-2 rounded-xl text-sm font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 shrink-0"
              style={{
                background: 'linear-gradient(135deg, #10b981, #059669)',
              }}
            >
              <SendIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>Join the live stadium chatter</span>
            <Link
              to="/login"
              className="px-3 py-1.5 rounded-lg font-bold text-white"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              Log in to chat
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
