import { computeScoreboard } from '../domain/scoreboard.js';
import { formatBallRow } from '../sim/runner.js';
import { verifyRewording } from './ask.js';
import { defaultLlm } from './llm.js';

export function extractInningsHighlights(inningsData, { teamName, innings }) {
  const highlights = [];
  const requiredNames = [teamName];

  // Highlight 1: Overall innings finish
  highlights.push(
    `${teamName} finished Innings ${innings} on ${inningsData.runs}/${inningsData.wickets} in ${inningsData.overs} overs (CRR ${Number(
      inningsData.runRate.toFixed(2)
    )}).`
  );

  // Highlight 2: Top batter knock
  const topBatter = [...inningsData.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  if (topBatter) {
    requiredNames.push(topBatter.name);
    highlights.push(
      `Top knock: ${topBatter.name} made ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours} fours, ${topBatter.sixes} sixes).`
    );
  } else {
    highlights.push(`Total boundaries: ${inningsData.fours} fours and ${inningsData.sixes} sixes.`);
  }

  // Highlight 3: Best bowling figures or biggest over
  const bestBowler = [...inningsData.bowlers].sort(
    (a, b) => b.wickets - a.wickets || a.runs - b.runs
  )[0];
  const overEntries = Object.entries(inningsData.overRuns || {});
  const biggestOver = overEntries.sort((a, b) => Number(b[1]) - Number(a[1]))[0];

  if (bestBowler && bestBowler.wickets > 0) {
    requiredNames.push(bestBowler.name);
    highlights.push(
      `Best bowling: ${bestBowler.name} returned ${bestBowler.wickets}/${bestBowler.runs} in ${bestBowler.overs} overs.`
    );
  } else if (biggestOver) {
    highlights.push(
      `Biggest over: Over ${biggestOver[0]} produced ${biggestOver[1]} runs (${inningsData.fours} fours, ${inningsData.sixes} sixes overall).`
    );
  } else {
    highlights.push(`Extras conceded: ${inningsData.extras.total}.`);
  }

  return { highlights: highlights.slice(0, 3), requiredNames };
}

export async function generateInningsSummary({ db, matchId, cycle, innings, llm = defaultLlm }) {
  const matchRes = await db.query('SELECT teams FROM matches WHERE id = $1', [matchId]);
  if (matchRes.rowCount === 0) return null;
  const teams = Array.isArray(matchRes.rows[0].teams) ? matchRes.rows[0].teams : ['India', 'Australia'];

  const ballsRes = await db.query(
    `SELECT match_id, seq, cycle, innings, over, ball, legal, runs, extra_type, wicket, batter, bowler, commentary, created_at
     FROM balls
     WHERE match_id = $1 AND cycle = $2
     ORDER BY seq ASC`,
    [matchId, cycle]
  );
  const balls = ballsRes.rows.map(formatBallRow);
  const sb = computeScoreboard(balls, teams, cycle);
  const innData = innings === 1 ? sb.innings1 : sb.innings2;
  const teamName = innings === 1 ? teams[0] : teams[1];

  const { highlights: baseHighlights, requiredNames } = extractInningsHighlights(innData, {
    teamName,
    innings,
  });

  let finalHighlights = baseHighlights;

  if (llm && llm.isConfigured()) {
    try {
      const raw = await llm.generateText({
        systemPrompt:
          'Polish these 3 cricket innings highlights into crisp broadcast bullets. Return ONLY a JSON array of 3 strings. Keep EVERY number and EVERY player/team name 100% identical.',
        userPrompt: JSON.stringify(baseHighlights),
        timeoutMs: 3000,
        maxTokens: 240,
        temperature: 0.3,
      });
      if (raw) {
        const cleaned = raw.replace(/```json|```/gi, '').trim();
        const parsed = JSON.parse(cleaned);
        if (
          Array.isArray(parsed) &&
          parsed.length === 3 &&
          parsed.every((line, idx) => verifyRewording(baseHighlights[idx], line, requiredNames))
        ) {
          finalHighlights = parsed.map((s) => s.trim());
        }
      }
    } catch {
      // Keep deterministic highlights
    }
  }

  return {
    type: 'innings_summary',
    matchId,
    cycle,
    innings,
    teamName,
    highlights: finalHighlights,
  };
}
