import { defaultLlm } from './llm.js';

const BANNED_PATTERNS = [
  /\b(fuck|fucking|fucked|fucker|motherfucker)\b/i,
  /\b(shit|bullshit|shitty)\b/i,
  /\b(bitch|bitches|bastard|asshole|dickhead|cunt|dumbass|scumbag)\b/i,
  /\b(retard|retarded|faggot|nigger|chink|spic|kike)\b/i,
  /\b(kill yourself|kys|go die|i will kill you)\b/i,
];

export function checkWordList(text) {
  const normalized = String(text || '')
    .replace(/[@4]/g, 'a')
    .replace(/[1!|]/g, 'i')
    .replace(/[3]/g, 'e')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's');

  for (const pattern of BANNED_PATTERNS) {
    if (pattern.test(text) || pattern.test(normalized)) {
      return false;
    }
  }
  return true;
}

export async function moderateMessage(text, { llm = defaultLlm, timeoutMs = 1500 } = {}) {
  // 1. Word list always runs first (fast, works even if LLM is down)
  if (!checkWordList(text)) {
    return {
      allowed: false,
      reason: 'Message violates community guidelines',
      source: 'wordlist',
    };
  }

  // 2. Optional LLM moderation with a short timeout
  if (llm && llm.isConfigured()) {
    try {
      const verdict = await llm.generateText({
        systemPrompt:
          'You are a strict live sports chat moderator. Reply with ONLY one word: ALLOW or BLOCK. Block harassment, hate speech, slurs, profanity, or threats. Allow normal cricket banter and excitement.',
        userPrompt: `Classify this fan chat message:\n"""${text}"""`,
        timeoutMs,
        maxTokens: 10,
        temperature: 0,
      });

      if (verdict && verdict.toUpperCase().includes('BLOCK')) {
        return {
          allowed: false,
          reason: 'Message flagged as abusive by moderation',
          source: 'llm',
        };
      }
      if (verdict) {
        return { allowed: true, reason: null, source: 'llm' };
      }
    } catch {
      // LLM failed or timed out — word list already applied above
    }
  }

  return { allowed: true, reason: null, source: 'wordlist' };
}
