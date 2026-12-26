let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, durationSec, type = 'triangle', gainPeak = 0.08, delaySec = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playBallSound(ball) {
  try {
    if (ball.wicket) {
      playTone(340, 0.16, 'sawtooth', 0.06, 0);
      playTone(220, 0.28, 'sawtooth', 0.07, 0.12);
    } else if (ball.runs === 6) {
      playTone(523.25, 0.14, 'triangle', 0.08, 0);
      playTone(659.25, 0.14, 'triangle', 0.08, 0.09);
      playTone(783.99, 0.24, 'triangle', 0.09, 0.18);
    } else if (ball.runs === 4) {
      playTone(493.88, 0.12, 'triangle', 0.07, 0);
      playTone(659.25, 0.18, 'triangle', 0.07, 0.08);
    }
  } catch {
    // ignore audio restrictions
  }
}

export function playPointsSound(points) {
  try {
    if (points >= 10) {
      playTone(587.33, 0.12, 'sine', 0.08, 0);
      playTone(880, 0.25, 'sine', 0.08, 0.1);
    } else if (points > 0) {
      playTone(523.25, 0.16, 'sine', 0.06, 0);
    }
  } catch {
    // ignore
  }
}
