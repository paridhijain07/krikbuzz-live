import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';

export function ChatPanel({ matchId, messages, loading, error }) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');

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
    <section className="card p-4 sm:p-5 flex flex-col" aria-label="Live fan chat">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-base font-bold">Fan Chat</h2>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          5 msgs / 10s • Moderated
        </span>
      </div>

      <div
        className="rounded-lg p-3 mb-3 h-64 overflow-y-auto space-y-2 border"
        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
        aria-live="polite"
      >
        {loading ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Loading chat...</p>
        ) : error ? (
          <p role="alert" className="text-xs" style={{ color: 'var(--danger)' }}>{error}</p>
        ) : messages.length === 0 ? (
          <p className="text-xs text-center py-8" style={{ color: 'var(--text-muted)' }}>
            No fan messages yet. Say hello to the crowd!
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="text-sm break-words">
              <span className="font-bold text-xs mr-1.5" style={{ color: 'var(--accent)' }}>
                {m.userName}
              </span>
              {/* Strictly rendered as plain JSX text node — NEVER HTML */}
              <span>{m.text}</span>
            </div>
          ))
        )}
      </div>

      {sendError && (
        <p
          role="alert"
          className="text-xs font-medium px-3 py-2 rounded-lg mb-2"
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
            placeholder="Cheer for your team..."
            className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm border"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Send
          </button>
        </form>
      ) : (
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          <Link to="/login" className="font-bold underline" style={{ color: 'var(--accent)' }}>
            Log in
          </Link>{' '}
          to join the live fan chat.
        </p>
      )}
    </section>
  );
}
