export const MAX_OVERS = 20;
export const BALLS_PER_OVER = 6;
export const MAX_LEGAL_BALLS = MAX_OVERS * BALLS_PER_OVER;
export const MAX_WICKETS = 10;

export function formatOvers(legalBalls) {
  const safe = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const overs = Math.floor(safe / BALLS_PER_OVER);
  const balls = safe % BALLS_PER_OVER;
  return `${overs}.${balls}`;
}

export function calcRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return (runs * BALLS_PER_OVER) / legalBalls;
}

export function calcRequiredRate(runs, target, legalBalls, maxLegalBalls = MAX_LEGAL_BALLS) {
  if (target === null || target === undefined) return null;
  const runsNeeded = target - runs;
  if (runsNeeded <= 0) return 0;
  const ballsRemaining = maxLegalBalls - legalBalls;
  if (ballsRemaining <= 0) return null;
  return (runsNeeded * BALLS_PER_OVER) / ballsRemaining;
}

export function getBatterRuns(ball) {
  const extraType = ball.extraType ?? ball.extra_type ?? null;
  if (extraType === 'wide') return 0;
  if (extraType === 'noball') return Math.max(0, ball.runs - 1);
  return ball.runs;
}

export function computeInningsScoreboard(balls = [], target = null) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let wides = 0;
  let noballs = 0;
  let fours = 0;
  let sixes = 0;
  let completed = false;
  let endReason = null;

  const battersMap = new Map();
  const bowlersMap = new Map();
  const overRuns = new Map();

  for (const ball of balls) {
    if (completed) break;

    const extraType = ball.extraType ?? ball.extra_type ?? null;
    const isLegal = Boolean(ball.legal);
    const isWicket = Boolean(ball.wicket);
    const ballRuns = Number(ball.runs) || 0;
    const batterRuns = getBatterRuns(ball);

    runs += ballRuns;
    if (isLegal) legalBalls += 1;
    if (isWicket) wickets += 1;
    if (extraType === 'wide') wides += 1;
    if (extraType === 'noball') noballs += 1;
    if (batterRuns === 4) fours += 1;
    if (batterRuns === 6) sixes += 1;

    if (ball.over != null) {
      overRuns.set(ball.over, (overRuns.get(ball.over) || 0) + ballRuns);
    }

    if (ball.batter) {
      if (!battersMap.has(ball.batter)) {
        battersMap.set(ball.batter, {
          name: ball.batter,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          out: false,
        });
      }
      const b = battersMap.get(ball.batter);
      b.runs += batterRuns;
      if (extraType !== 'wide') b.balls += 1;
      if (batterRuns === 4) b.fours += 1;
      if (batterRuns === 6) b.sixes += 1;
      if (isWicket) b.out = true;
    }

    if (ball.bowler) {
      if (!bowlersMap.has(ball.bowler)) {
        bowlersMap.set(ball.bowler, {
          name: ball.bowler,
          runs: 0,
          legalBalls: 0,
          wickets: 0,
        });
      }
      const bw = bowlersMap.get(ball.bowler);
      bw.runs += ballRuns;
      if (isLegal) bw.legalBalls += 1;
      if (isWicket) bw.wickets += 1;
    }

    if (target !== null && runs >= target) {
      completed = true;
      endReason = 'target_reached';
    } else if (wickets >= MAX_WICKETS) {
      completed = true;
      endReason = 'all_out';
    } else if (legalBalls >= MAX_LEGAL_BALLS) {
      completed = true;
      endReason = 'overs_completed';
    }
  }

  const runRate = calcRunRate(runs, legalBalls);
  const requiredRate = completed ? null : calcRequiredRate(runs, target, legalBalls);

  const bowlers = [...bowlersMap.values()].map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: calcRunRate(bw.runs, bw.legalBalls),
  }));

  return {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate,
    requiredRate,
    target,
    extras: { total: wides + noballs, wides, noballs },
    fours,
    sixes,
    completed,
    endReason,
    batters: [...battersMap.values()],
    bowlers,
    overRuns: Object.fromEntries(overRuns),
  };
}

export function computeScoreboard(balls = [], teams = ['India', 'Australia'], cycleOverride = null) {
  const sorted = [...balls].sort((a, b) => a.seq - b.seq);
  const activeCycle =
    cycleOverride ?? (sorted.length > 0 ? sorted[sorted.length - 1].cycle : 1);
  const cycleBalls = sorted.filter((b) => b.cycle === activeCycle);

  const inn1Balls = cycleBalls.filter((b) => b.innings === 1);
  const inn2Balls = cycleBalls.filter((b) => b.innings === 2);

  const innings1 = computeInningsScoreboard(inn1Balls, null);
  const target = innings1.completed ? innings1.runs + 1 : null;
  const innings2 = computeInningsScoreboard(inn2Balls, target);

  const currentInnings = innings1.completed ? 2 : 1;
  const active = currentInnings === 1 ? innings1 : innings2;
  const matchCompleted = innings1.completed && innings2.completed;

  let result = null;
  if (matchCompleted) {
    if (innings2.runs >= target) {
      const wicketsLeft = MAX_WICKETS - innings2.wickets;
      result = `${teams[1]} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
    } else if (innings2.runs === innings1.runs) {
      result = 'Match tied';
    } else {
      const margin = innings1.runs - innings2.runs;
      result = `${teams[0]} won by ${margin} run${margin === 1 ? '' : 's'}`;
    }
  }

  // Next over that has NOT started yet in the active innings (null if on over 20 or match completed)
  let openOver = null;
  if (!matchCompleted) {
    const activeBalls = currentInnings === 1 ? inn1Balls : inn2Balls;
    if (activeBalls.length === 0) {
      openOver = 1;
    } else {
      const startedMaxOver = Math.max(...activeBalls.map((b) => b.over));
      const nextUnstarted = startedMaxOver + 1;
      openOver = nextUnstarted <= MAX_OVERS ? nextUnstarted : null;
    }
  }

  const lastBall = cycleBalls.length > 0 ? cycleBalls[cycleBalls.length - 1] : null;

  return {
    cycle: activeCycle,
    teams,
    innings: currentInnings,
    battingTeam: currentInnings === 1 ? teams[0] : teams[1],
    bowlingTeam: currentInnings === 1 ? teams[1] : teams[0],
    runs: active.runs,
    wickets: active.wickets,
    legalBalls: active.legalBalls,
    overs: active.overs,
    runRate: active.runRate,
    requiredRate: active.requiredRate,
    target,
    runsNeeded:
      currentInnings === 2 && target !== null && !matchCompleted
        ? Math.max(0, target - active.runs)
        : null,
    ballsRemaining:
      currentInnings === 2 && !matchCompleted
        ? Math.max(0, MAX_LEGAL_BALLS - active.legalBalls)
        : null,
    completed: matchCompleted,
    result,
    openOver,
    lastSeq: sorted.length > 0 ? sorted[sorted.length - 1].seq : 0,
    lastBall,
    innings1,
    innings2,
  };
}
