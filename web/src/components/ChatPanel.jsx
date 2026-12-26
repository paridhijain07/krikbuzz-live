import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';
import { SendIcon } from './Icons.jsx';

const NAME_COLORS = ['#c81e2b', '#1d4ed8', '#b45309', '#0f766e', '#6d28d9', '#374151'];
const QUICK_CHANTS = ['What a shot!', 'BIG SIX!', 'WICKET!', 'Tight over!', 'What a match!'];

function getNameColor(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % NAME_COLORS.length;
  }
  return NAME_COLORS[Math.abs(hash) % NAME_COLORS.length];
}

function formatTime(iso) {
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
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function sendMessage(rawText) {
    const trimmed = rawText.trim();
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

  function handleSubmit(e) {
    e.preventDefault();
    sendMessage(text);
  }

  return (
    <section className="panel overflow-hidden flex flex-col" aria-label="Live fan chat">
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
      >
        <h2 className="text-xs font-bold uppercase tracking-wider">Fan Chat</h2>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Moderated · 5/10s
        </span>
      </div>

      <div
        ref={listRef}
        className="px-4 py-3 h-64 overflow-y-auto kb-scroll space-y-2.5"
        style={{ backgroundColor: 'var(--surface-subtle)' }}
        aria-live="polite"
      >
        {loading ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Loading messages…</p>
        ) : error ? (
          <p role="alert" className="text-xs" style={{ color: 'var(--danger)' }}>{error}</p>
        ) : messages.length === 0 ? (
          <p className="text-xs py-10 text-center" style={{ color: 'var(--text-muted)' }}>
            No fan messages yet. Tap a chant below or write your own!
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="text-[13px] leading-snug break-words">
              <span className="text-[10px] tabular-nums mr-1.5" style={{ color: 'var(--text-muted)' }}>
                {formatTime(m.createdAt)}
              </span>
              <span className="font-bold mr-1.5" style={{ color: getNameColor(m.userName) }}>
                {m.userName}
              </span>
              {/* Strictly plain text node — never rendered as HTML */}
              <span style={{ color: 'var(--text-secondary)' }}>{m.text}</span>
            </div>
          ))
        )}
      </div>

      <div className="p-3 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
        {user && (
          <div className="flex items-center gap-1.5 overflow-x-auto kb-scroll pb-0.5">
            {QUICK_CHANTS.map((chant) => (
              <button
                key={chant}
                type="button"
                disabled={sending}
                onClick={() => sendMessage(chant)}
                className="px-2 py-0.5 rounded text-[11px] font-medium border shrink-0 cursor-pointer transition-colors disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-secondary)',
                }}
              >
                {chant}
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

        {user ? (
          <form onSubmit={handleSubmit} className="flex gap-1.5">
            <label htmlFor="chat-input" className="sr-only">
              Send a fan chat message
            </label>
            <input
              id="chat-input"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder="Write a message…"
              className="flex-1 min-w-0 px-3 py-2 rounded text-sm border"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text)',
              }}
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send chat message"
              className="btn-ink px-3 py-2 rounded text-sm font-semibold inline-flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0"
            >
              <SendIcon className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>Sign in to join the chat.</span>
            <Link to="/login" className="font-semibold underline" style={{ color: 'var(--text)' }}>
              Log in
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
