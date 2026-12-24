import { useRef, useState } from 'react';
import { apiFetch } from '../services/api.js';

const SAMPLE_QUESTIONS = [
  'Who is the top scorer?',
  'How many sixes?',
  'What is the current run rate?',
  'What is the match situation?',
];

export function AskPanel({ matchId }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  async function submitQuestion(qText) {
    const trimmed = qText.trim();
    if (trimmed.length < 2) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: { question: trimmed },
      });
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          question: trimmed,
          answer: data.answer,
          grounded: data.grounded,
          intent: data.intent,
        },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    submitQuestion(question);
  }

  function toggleVoice() {
    if (!speechSupported) return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRecognition();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion(transcript);
        submitQuestion(transcript);
      }
    };
    recognitionRef.current = rec;
    rec.start();
  }

  return (
    <section className="card p-4 sm:p-5" aria-label="Ask the Match">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="text-base font-bold">Ask the Match</h2>
        <span className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
          100% DB-grounded
        </span>
      </div>
      <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
        Ask about top scorer, sixes, wickets, run rate, match situation, or any current batter.
      </p>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {SAMPLE_QUESTIONS.map((sample) => (
          <button
            key={sample}
            type="button"
            disabled={loading}
            onClick={() => submitQuestion(sample)}
            className="text-xs px-2.5 py-1 rounded-full border cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            {sample}
          </button>
        ))}
      </div>

      <form onSubmit={handleFormSubmit} className="flex gap-2 mb-3">
        <label htmlFor="ask-input" className="sr-only">
          Ask a question about the live match
        </label>
        <input
          id="ask-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={250}
          placeholder="e.g., Who is the top scorer?"
          className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm border"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        />
        {speechSupported && (
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
            aria-pressed={listening}
            className="px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer shrink-0"
            style={{
              borderColor: listening ? 'var(--danger)' : 'var(--border)',
              backgroundColor: listening ? 'var(--danger-soft)' : 'var(--surface-muted)',
              color: listening ? 'var(--danger)' : 'var(--text)',
            }}
          >
            {listening ? 'Listening...' : 'Voice'}
          </button>
        )}
        <button
          type="submit"
          disabled={loading || question.trim().length < 2}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-50 shrink-0"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          {loading ? '...' : 'Ask'}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-xs mb-3" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}

      {history.length === 0 ? (
        <p className="text-xs py-3 text-center" style={{ color: 'var(--text-muted)' }}>
          Ask a question above or tap a quick stat chip to query live match data.
        </p>
      ) : (
        <div className="space-y-2.5 max-h-60 overflow-y-auto">
          {history.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-lg border text-sm"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
            >
              <p className="text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Q: {item.question}
              </p>
              <p className="leading-snug">{item.answer}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
