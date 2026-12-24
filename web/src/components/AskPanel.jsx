import { useRef, useState } from 'react';
import { apiFetch } from '../services/api.js';
import { MicIcon } from './Icons.jsx';

const QUICK_PROMPTS = [
  'Who is the top scorer?',
  'How many sixes?',
  'What is the run rate?',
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
    <section className="panel overflow-hidden" aria-label="Ask the Match">
      <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
        <h2 className="text-xs font-bold uppercase tracking-wider">Ask the Match</h2>
      </div>

      <div className="p-4">
        <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
          Query verified live stats: top scorer, sixes, wickets, run rate, match situation, or any batter.
        </p>

        <div className="flex flex-wrap gap-1.5 mb-3">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => submitQuestion(prompt)}
              className="text-xs font-medium px-2.5 py-1 rounded border cursor-pointer transition-colors"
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

        <form onSubmit={handleFormSubmit} className="flex gap-2 mb-4">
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
            className="flex-1 min-w-0 px-3 py-2 rounded text-sm border"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text)',
            }}
          />
          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
              aria-pressed={listening}
              title="Ask by voice"
              className="w-9 h-9 rounded inline-flex items-center justify-center border cursor-pointer shrink-0"
              style={{
                borderColor: listening ? 'var(--brand)' : 'var(--border-strong)',
                backgroundColor: listening ? 'var(--brand-soft)' : 'var(--surface)',
                color: listening ? 'var(--brand)' : 'var(--text-secondary)',
              }}
            >
              <MicIcon className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            disabled={loading || question.trim().length < 2}
            className="btn-ink px-4 py-2 rounded text-sm font-semibold cursor-pointer disabled:opacity-40 shrink-0"
          >
            {loading ? '…' : 'Ask'}
          </button>
        </form>

        {error && (
          <p role="alert" className="text-xs mb-3" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        )}

        {history.length === 0 ? (
          <p className="text-xs py-4 text-center border-t" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
            Pick a question above or type your own to look up live match numbers.
          </p>
        ) : (
          <div className="divide-y border-t" style={{ borderColor: 'var(--border)' }}>
            {history.map((item) => (
              <div key={item.id} className="py-3 space-y-1">
                <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {item.question}
                </p>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text)' }}>
                  {item.answer}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
