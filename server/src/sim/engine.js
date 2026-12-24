import {
  BALLS_PER_OVER,
  MAX_LEGAL_BALLS,
  MAX_OVERS,
  MAX_WICKETS,
  getBatterRuns,
} from '../domain/scoreboard.js';

export const TEAM_SQUADS = {
  India: {
    batters: [
      'Rohit Sharma',
      'Yashasvi Jaiswal',
      'Virat Kohli',
      'Suryakumar Yadav',
      'Rishabh Pant',
      'Hardik Pandya',
      'Ravindra Jadeja',
      'Axar Patel',
      'Kuldeep Yadav',
      'Jasprit Bumrah',
      'Arshdeep Singh',
    ],
    bowlers: [
      'Jasprit Bumrah',
      'Arshdeep Singh',
      'Hardik Pandya',
      'Kuldeep Yadav',
      'Ravindra Jadeja',
      'Axar Patel',
    ],
  },
  Australia: {
    batters: [
      'Travis Head',
      'David Warner',
      'Mitchell Marsh',
      'Glenn Maxwell',
      'Marcus Stoinis',
      'Tim David',
      'Matthew Wade',
      'Pat Cummins',
      'Mitchell Starc',
      'Adam Zampa',
      'Josh Hazlewood',
    ],
    bowlers: [
      'Mitchell Starc',
      'Josh Hazlewood',
      'Pat Cummins',
      'Adam Zampa',
      'Glenn Maxwell',
      'Marcus Stoinis',
    ],
  },
};

function getSquad(teamName) {
  if (TEAM_SQUADS[teamName]) return TEAM_SQUADS[teamName];
  return {
    batters: Array.from({ length: 11 }, (_, i) => `${teamName} Batter ${i + 1}`),
    bowlers: Array.from({ length: 6 }, (_, i) => `${teamName} Bowler ${i + 1}`),
  };
}

export function createInitialInningsState({ teams, cycle, innings, target, seq }) {
  const battingTeam = innings === 1 ? teams[0] : teams[1];
  const bowlingTeam = innings === 1 ? teams[1] : teams[0];
  return {
    teams,
    cycle,
    innings,
    seq,
    over: 1,
    ballInOver: 0,
    overStarted: false,
    legalBalls: 0,
    runs: 0,
    wickets: 0,
    target,
    battingTeam,
    bowlingTeam,
    strikerIdx: 0,
    nonStrikerIdx: 1,
    nextBatterIdx: 2,
    bowlerIdx: 0,
    matchCompleted: false,
  };
}

export function buildMatchStateFromBalls({
  teams = ['India', 'Australia'],
  cycle = 1,
  balls = [],
  lastSeq = 0,
}) {
  const sorted = [...balls]
    .filter((b) => b.cycle === cycle)
    .sort((a, b) => a.seq - b.seq);

  let state = createInitialInningsState({
    teams,
    cycle,
    innings: 1,
    target: null,
    seq: lastSeq,
  });

  if (sorted.length === 0) {
    return state;
  }

  for (const ball of sorted) {
    // Advance state deterministically using the recorded ball
    if (ball.innings !== state.innings) {
      const target = state.runs + 1;
      state = createInitialInningsState({
        teams,
        cycle,
        innings: ball.innings,
        target,
        seq: lastSeq,
      });
    }

    state.over = ball.over;
    state.overStarted = true;
    state.runs += ball.runs;
    if (ball.legal) {
      state.legalBalls += 1;
      state.ballInOver += 1;
    }

    const batterRuns = getBatterRuns(ball);
    if (ball.wicket) {
      state.wickets += 1;
      state.strikerIdx = Math.min(state.nextBatterIdx, 10);
      state.nextBatterIdx += 1;
    } else if (batterRuns % 2 === 1) {
      const tmp = state.strikerIdx;
      state.strikerIdx = state.nonStrikerIdx;
      state.nonStrikerIdx = tmp;
    }

    const inningsEnded =
      (state.target !== null && state.runs >= state.target) ||
      state.wickets >= MAX_WICKETS ||
      state.legalBalls >= MAX_LEGAL_BALLS;

    if (inningsEnded) {
      if (state.innings === 1) {
        state = createInitialInningsState({
          teams,
          cycle,
          innings: 2,
          target: state.runs + 1,
          seq: lastSeq,
        });
      } else {
        state.matchCompleted = true;
      }
    } else if (ball.legal && state.ballInOver >= BALLS_PER_OVER) {
      state.over += 1;
      state.ballInOver = 0;
      state.overStarted = false;
      const tmp = state.strikerIdx;
      state.strikerIdx = state.nonStrikerIdx;
      state.nonStrikerIdx = tmp;
      state.bowlerIdx = (state.bowlerIdx + 1) % 6;
    }
  }

  state.seq = Math.max(lastSeq, sorted[sorted.length - 1].seq);
  return state;
}

function rollOutcome(rng) {
  const r = rng();
  if (r < 0.04) {
    return { legal: false, runs: 1, extraType: 'wide', wicket: false };
  }
  if (r < 0.06) {
    const nbBat = rng() < 0.35 ? 4 : rng() < 0.7 ? 1 : 0;
    return { legal: false, runs: 1 + nbBat, extraType: 'noball', wicket: false };
  }
  if (r < 0.115) {
    return { legal: true, runs: 0, extraType: null, wicket: true };
  }
  if (r < 0.395) {
    return { legal: true, runs: 0, extraType: null, wicket: false };
  }
  if (r < 0.695) {
    return { legal: true, runs: 1, extraType: null, wicket: false };
  }
  if (r < 0.805) {
    return { legal: true, runs: 2, extraType: null, wicket: false };
  }
  if (r < 0.82) {
    return { legal: true, runs: 3, extraType: null, wicket: false };
  }
  if (r < 0.94) {
    return { legal: true, runs: 4, extraType: null, wicket: false };
  }
  return { legal: true, runs: 6, extraType: null, wicket: false };
}

export function generateNextBall(prevState, rng = Math.random) {
  let state = { ...prevState };
  let newCycleStarted = false;

  if (state.matchCompleted) {
    state = createInitialInningsState({
      teams: state.teams,
      cycle: state.cycle + 1,
      innings: 1,
      target: null,
      seq: state.seq,
    });
    newCycleStarted = true;
  }

  const battingSquad = getSquad(state.battingTeam);
  const bowlingSquad = getSquad(state.bowlingTeam);

  const batter = battingSquad.batters[state.strikerIdx] || battingSquad.batters[0];
  const bowler = bowlingSquad.bowlers[state.bowlerIdx % bowlingSquad.bowlers.length];

  const outcome = rollOutcome(rng);
  const seq = state.seq + 1;
  const overStartedNow = !state.overStarted;
  const ballNumber = outcome.legal ? state.ballInOver + 1 : state.ballInOver;

  const ball = {
    seq,
    cycle: state.cycle,
    innings: state.innings,
    over: state.over,
    ball: ballNumber,
    legal: outcome.legal,
    runs: outcome.runs,
    extraType: outcome.extraType,
    wicket: outcome.wicket,
    batter,
    bowler,
  };

  let nextState = {
    ...state,
    seq,
    overStarted: true,
    runs: state.runs + outcome.runs,
    legalBalls: state.legalBalls + (outcome.legal ? 1 : 0),
    ballInOver: state.ballInOver + (outcome.legal ? 1 : 0),
  };

  const batterRuns = getBatterRuns(ball);
  if (outcome.wicket) {
    nextState.wickets += 1;
    nextState.strikerIdx = Math.min(nextState.nextBatterIdx, 10);
    nextState.nextBatterIdx += 1;
  } else if (batterRuns % 2 === 1) {
    const tmp = nextState.strikerIdx;
    nextState.strikerIdx = nextState.nonStrikerIdx;
    nextState.nonStrikerIdx = tmp;
  }

  const reachedTarget =
    nextState.target !== null && nextState.runs >= nextState.target;
  const allOut = nextState.wickets >= MAX_WICKETS;
  const oversDone = nextState.legalBalls >= MAX_LEGAL_BALLS;
  const inningsCompleted = reachedTarget || allOut || oversDone;
  const overCompleted =
    (outcome.legal && nextState.ballInOver >= BALLS_PER_OVER) || inningsCompleted;

  let matchCompleted = false;

  if (inningsCompleted) {
    if (nextState.innings === 1) {
      nextState = createInitialInningsState({
        teams: nextState.teams,
        cycle: nextState.cycle,
        innings: 2,
        target: nextState.runs + 1,
        seq,
      });
    } else {
      nextState.matchCompleted = true;
      matchCompleted = true;
    }
  } else if (overCompleted) {
    nextState.over = Math.min(MAX_OVERS, nextState.over + 1);
    nextState.ballInOver = 0;
    nextState.overStarted = false;
    const tmp = nextState.strikerIdx;
    nextState.strikerIdx = nextState.nonStrikerIdx;
    nextState.nonStrikerIdx = tmp;
    nextState.bowlerIdx = (nextState.bowlerIdx + 1) % bowlingSquad.bowlers.length;
  }

  return {
    ball,
    nextState,
    overStarted: overStartedNow,
    overCompleted,
    inningsCompleted,
    completedInnings: inningsCompleted ? ball.innings : null,
    matchCompleted,
    newCycleStarted,
  };
}
