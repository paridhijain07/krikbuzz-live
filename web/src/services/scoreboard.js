const MAX_OVERS = 20;
const BALLS_PER_OVER = 6;
const MAX_LEGAL_BALLS = MAX_OVERS * BALLS_PER_OVER;
const MAX_WICKETS = 10;

export function formatOvers(legalBalls) {
  const safe = Math.max(0, Math.floor(Number(legalBalls) || 0));
  return `${Math.floor(safe / BALLS_PER_OVER)}.${safe % BALLS_PER_OVER}`;
}

function getBatterRuns(ball) {
  if (ball.extraType === 'wide') return 0;
  if (ball.extraType === 'noball') return Math.max(0, ball.runs - 1);
  return ball.runs;
}

function computeInnings(balls, target = null) {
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

  for (const ball of balls) {
    if (completed) break;
    const batterRuns = getBatterRuns(ball);
    runs += ball.runs;
    if (ball.legal) legalBalls += 1;
    if (ball.wicket) wickets += 1;
    if (ball.extraType === 'wide') wides += 1;
    if (ball.extraType === 'noball') noballs += 1;
    if (batterRuns === 4) fours += 1;
    if (batterRuns === 6) sixes += 1;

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
      if (ball.extraType !== 'wide') b.balls += 1;
      if (batterRuns === 4) b.fours += 1;
      if (batterRuns === 6) b.sixes += 1;
      if (ball.wicket) b.out = true;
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
      bw.runs += ball.runs;
      if (ball.legal) bw.legalBalls += 1;
      if (ball.wicket) bw.wickets += 1;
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

  const runRate = legalBalls === 0 ? 0 : (runs * 6) / legalBalls;
  const ballsRemaining = Math.max(0, MAX_LEGAL_BALLS - legalBalls);
  const runsNeeded = target === null ? null : Math.max(0, target - runs);
  const requiredRate =
    completed || target === null || ballsRemaining === 0
      ? null
      : (runsNeeded * 6) / ballsRemaining;

  return {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate,
    requiredRate,
    target,
    fours,
    sixes,
    extras: { total: wides + noballs, wides, noballs },
    completed,
    endReason,
    batters: [...battersMap.values()],
    bowlers: [...bowlersMap.values()].map((bw) => ({
      ...bw,
      overs: formatOvers(bw.legalBalls),
      economy: bw.legalBalls === 0 ? 0 : (bw.runs * 6) / bw.legalBalls,
    })),
  };
}

export function computeClientScoreboard(balls, teams = ['India', 'Australia'], fallbackCycle = 1) {
  const sorted = [...balls].sort((a, b) => a.seq - b.seq);
  const activeCycle = sorted.length > 0 ? sorted[sorted.length - 1].cycle : fallbackCycle;
  const cycleBalls = sorted.filter((b) => b.cycle === activeCycle);
  const inn1Balls = cycleBalls.filter((b) => b.innings === 1);
  const inn2Balls = cycleBalls.filter((b) => b.innings === 2);

  const innings1 = computeInnings(inn1Balls, null);
  const target = innings1.completed ? innings1.runs + 1 : null;
  const innings2 = computeInnings(inn2Balls, target);

  const currentInnings = innings1.completed ? 2 : 1;
  const active = currentInnings === 1 ? innings1 : innings2;
  const matchCompleted = innings1.completed && innings2.completed;

  let result = null;
  if (matchCompleted) {
    if (innings2.runs >= target) {
      const left = MAX_WICKETS - innings2.wickets;
      result = `${teams[1]} won by ${left} wicket${left === 1 ? '' : 's'}`;
    } else if (innings2.runs === innings1.runs) {
      result = 'Match tied';
    } else {
      const diff = innings1.runs - innings2.runs;
      result = `${teams[0]} won by ${diff} run${diff === 1 ? '' : 's'}`;
    }
  }

  let openOver = null;
  if (!matchCompleted) {
    const activeBalls = currentInnings === 1 ? inn1Balls : inn2Balls;
    if (activeBalls.length === 0) {
      openOver = 1;
    } else {
      const maxOver = Math.max(...activeBalls.map((b) => b.over));
      openOver = maxOver + 1 <= MAX_OVERS ? maxOver + 1 : null;
    }
  }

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
    cycleBalls,
    innings1,
    innings2,
  };
}
