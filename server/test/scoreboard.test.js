import { describe, expect, it } from 'vitest';
import {
  calcRunRate,
  computeInningsScoreboard,
  computeScoreboard,
  formatOvers,
} from '../src/domain/scoreboard.js';

describe('Phase 3: scoreboard.js unit tests', () => {
  it('a wide adds runs but not a legal ball', () => {
    const inn = computeInningsScoreboard([
      { seq: 1, over: 1, ball: 0, legal: false, runs: 1, extraType: 'wide', wicket: false, batter: 'A', bowler: 'B' },
    ]);
    expect(inn.runs).toBe(1);
    expect(inn.legalBalls).toBe(0);
    expect(inn.overs).toBe('0.0');
    expect(inn.runRate).toBe(0);
  });

  it('17 overs and 3 balls shows 17.3', () => {
    expect(formatOvers(17 * 6 + 3)).toBe('17.3');
  });

  it('run rate is runs * 6 / legalBalls, and 0 when no legal ball has been bowled', () => {
    expect(calcRunRate(5, 0)).toBe(0);
    expect(calcRunRate(45, 30)).toBe(9);
    expect(calcRunRate(10, 7)).toBeCloseTo((10 * 6) / 7, 10);
  });

  it('a wicket increases wickets and innings ends at 10', () => {
    const balls = Array.from({ length: 12 }, (_, i) => ({
      seq: i + 1,
      cycle: 1,
      innings: 1,
      over: Math.floor(i / 6) + 1,
      ball: (i % 6) + 1,
      legal: true,
      runs: 0,
      extraType: null,
      wicket: true,
      batter: `Batter ${i + 1}`,
      bowler: 'Bowler 1',
    }));

    const inn = computeInningsScoreboard(balls);
    expect(inn.wickets).toBe(10);
    expect(inn.legalBalls).toBe(10);
    expect(inn.completed).toBe(true);
    expect(inn.endReason).toBe('all_out');
  });

  it('the chase ends as soon as the target is reached', () => {
    // Innings 1: 10 wickets for 10 runs -> target = 11
    const inn1Balls = Array.from({ length: 10 }, (_, i) => ({
      seq: i + 1,
      cycle: 1,
      innings: 1,
      over: Math.floor(i / 6) + 1,
      ball: (i % 6) + 1,
      legal: true,
      runs: i === 0 ? 10 : 0,
      extraType: null,
      wicket: true,
      batter: `Ind ${i + 1}`,
      bowler: 'Aus 1',
    }));

    // Innings 2: 6, 6 (reaches 12 >= 11 on 2nd ball), plus an extra ball that should be ignored
    const inn2Balls = [
      { seq: 11, cycle: 1, innings: 2, over: 1, ball: 1, legal: true, runs: 6, extraType: null, wicket: false, batter: 'Aus 1', bowler: 'Ind 1' },
      { seq: 12, cycle: 1, innings: 2, over: 1, ball: 2, legal: true, runs: 6, extraType: null, wicket: false, batter: 'Aus 1', bowler: 'Ind 1' },
      { seq: 13, cycle: 1, innings: 2, over: 1, ball: 3, legal: true, runs: 4, extraType: null, wicket: false, batter: 'Aus 1', bowler: 'Ind 1' },
    ];

    const sb = computeScoreboard([...inn1Balls, ...inn2Balls], ['India', 'Australia'], 1);
    expect(sb.target).toBe(11);
    expect(sb.innings2.runs).toBe(12);
    expect(sb.innings2.legalBalls).toBe(2);
    expect(sb.innings2.completed).toBe(true);
    expect(sb.innings2.endReason).toBe('target_reached');
    expect(sb.completed).toBe(true);
    expect(sb.result).toContain('Australia won');
  });
});
