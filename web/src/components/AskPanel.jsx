import { useRef, useState } from 'react';
import { apiFetch } from '../services/api.js';
import { CheckCircleIcon, MicIcon, SparkleIcon } from './Icons.jsx';

const SAMPLE_QUESTIONS = [
  'Who is the top scorer?',
  'How many sixes?',
  'What is the run rate?',
  'Match situation?',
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
    <section className="kb-card overflow-hidden" aria-label="Ask the Match">
      <div
        className="px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <span
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center"
            style={{ backgroundColor: 'var(--six-soft)', color: 'var(--six)' }}
          >
            <SparkleIcon className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight leading-none">
              Ask the Match
            </h2>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Live stats queried straight from Postgres — zero hallucinations
            </p>
          </div>
        </div>
        <span
          className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <CheckCircleIcon className="w-3.5 h-3.5" />
          DB-Grounded
        </span>
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap gap-1.5 mb-3.5">
          {SAMPLE_QUESTIONS.map((sample) => (
            <button
              key={sample}
              type="button"
              disabled={loading}
              onClick={() => submitQuestion(sample)}
              className="text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                borderColor: 'var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              {sample}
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
            placeholder="Ask: Who is the top scorer? How many sixes?..."
            className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl text-sm border"
            style={{
              backgroundColor: 'var(--surface-elevated)',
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
              title="Ask by voice"
              className="w-10 h-10 rounded-xl inline-flex items-center justify-center border cursor-pointer shrink-0"
              style={{
                borderColor: listening ? 'var(--danger)' : 'var(--border)',
                backgroundColor: listening ? 'var(--danger-soft)' : 'var(--surface-elevated)',
                color: listening ? 'var(--danger)' : 'var(--text-secondary)',
              }}
            >
              <MicIcon className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            disabled={loading || question.trim().length < 2}
            className="px-4 py-2 rounded-xl text-sm font-bold text-white cursor-pointer disabled:opacity-45 shrink-0"
            style={{
              background: 'linear-gradient(135deg, #10b981, #059669)',
            }}
          >
            {loading ? '...' : 'Ask'}
          </button>
        </form>

        {error && (
          <p role="alert" className="text-xs font-semibold mb-3" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        )}

        {history.length === 0 ? (
          <div
            className="rounded-xl p-5 text-center border border-dashed"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface-elevated)' }}
          >
            <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Ask about top scorer, sixes, wickets, run rate, match situation, or any current batter.
            </p>
            <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              Predictions (&ldquo;Who will win?&rdquo;) and off-match trivia are politely declined.
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-72 overflow-y-auto kb-scroll">
            {history.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl border space-y-1.5"
                style={{
                  borderColor: item.grounded ? 'var(--accent-border)' : 'var(--border)',
                  backgroundColor: 'var(--surface-elevated)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                    {item.question}
                  </p>
                  <span
                    className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: item.grounded ? 'var(--accent-soft)' : 'var(--warning-soft)',
                      color: item.grounded ? 'var(--accent)' : 'var(--warning)',
                    }}
                  >
                    {item.grounded ? 'Verified' : 'Declined'}
                  </span>
                </div>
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
