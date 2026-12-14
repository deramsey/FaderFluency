import { describe, expect, it } from 'vitest';
import { buildPlayerData } from '../../src/player/data';
import {
  createInitialState,
  isComplete,
  reconcilePosition,
  reducePlayerState,
} from '../../src/player/state';

const lessonSrc = `@title Four steps
@extra mistake
@extra order
@problem
Complete all four steps.

@step Step A
@explain Why A?
@why Because A.
@work
work A

@step Step B
@hint Hint B
@wrong bad B
@wrong-why B was bad
@check answer B
@work
work B

@step Step C
@check answer C
@work
work C

@step Step D
@work
work D
`;

describe('reconcilePosition', () => {
  const data = buildPlayerData(lessonSrc);
  const worked = data.rungs[0]!;
  const mistake = data.rungs[1]!;
  const order = data.rungs[2]!;
  const fade1 = data.rungs[3]!;

  it('finds the same logical step in the new rung', () => {
    expect(reconcilePosition(worked, 2, fade1)).toBe(2);
    expect(reconcilePosition(fade1, 3, mistake)).toBe(3);
  });

  it('falls back to 0 when moving to an order rung', () => {
    expect(reconcilePosition(fade1, 2, order)).toBe(0);
  });

  it('falls back to 0 when step is not found in target rung', () => {
    const emptyRung = { ...worked, steps: [] };
    expect(reconcilePosition(worked, 2, emptyRung)).toBe(0);
    const partialRung = { ...worked, steps: [{ stepIndex: 0, mode: 'shown' as const }] };
    expect(reconcilePosition(worked, 2, partialRung)).toBe(0);
  });

  it('handles a one-step lesson', () => {
    const single = buildPlayerData('@title One\n@problem\nP\n@step Only\n@work\nonly work');
    expect(reconcilePosition(single.rungs[0]!, 0, single.rungs[1]!)).toBe(0);
  });
});

describe('reducePlayerState', () => {
  const data = buildPlayerData(lessonSrc);

  it('navigates next, back, and clamps out-of-range goto', () => {
    let s = createInitialState(data);
    expect(s.position).toBe(0);
    s = reducePlayerState(s, { type: 'next' }, data);
    expect(s.position).toBe(1);
    s = reducePlayerState(s, { type: 'back' }, data);
    expect(s.position).toBe(0);
    s = reducePlayerState(s, { type: 'back' }, data);
    expect(s.position).toBe(0);
    s = reducePlayerState(s, { type: 'goto', position: 99 }, data);
    expect(s.position).toBe(3);
    s = reducePlayerState(s, { type: 'goto', position: -5 }, data);
    expect(s.position).toBe(0);
  });

  it('keeps attempts and logical position when changing rungs', () => {
    let s = createInitialState(data);
    s = reducePlayerState(s, { type: 'setRung', index: 4 }, data); // fade rung
    s = reducePlayerState(s, { type: 'goto', position: 2 }, data);
    s = reducePlayerState(s, { type: 'typeAttempt', stepIndex: 2, text: 'my work' }, data);
    s = reducePlayerState(s, { type: 'openHint', stepIndex: 1 }, data);

    s = reducePlayerState(s, { type: 'setRung', index: 5 }, data);
    expect(s.position).toBe(2);
    expect(s.attempts[2]?.text).toBe('my work');
    expect(s.attempts[1]?.hintOpened).toBe(true);
  });

  it('handles explanations, reveal, self-rating, and order actions', () => {
    let s = createInitialState(data);
    s = reducePlayerState(s, { type: 'typeExplanation', stepIndex: 0, text: 'because' }, data);
    s = reducePlayerState(s, { type: 'revealExplanation', stepIndex: 0 }, data);
    expect(s.attempts[0]?.explanation).toBe('because');
    expect(s.attempts[0]?.explanationRevealed).toBe(true);

    s = reducePlayerState(s, { type: 'reveal', stepIndex: 3 }, data);
    expect(s.attempts[3]?.revealed).toBe(true);

    s = reducePlayerState(s, { type: 'selfRate', stepIndex: 3, rating: 'got-it' }, data);
    expect(s.attempts[3]?.selfRating).toBe('got-it');

    s = reducePlayerState(s, { type: 'reorder', rungIndex: 2, order: [0, 1, 2, 3] }, data);
    s = reducePlayerState(s, { type: 'checkOrder', rungIndex: 2 }, data);
    expect(s.orderChecked[2]).toEqual({ correct: true, rightCount: 4, total: 4, revealed: false });

    s = reducePlayerState(s, { type: 'revealOrder', rungIndex: 2 }, data);
    expect(s.orderChecked[2]?.revealed).toBe(true);
  });

  it('startOver resets state to startRung and clears attempts', () => {
    const custom = buildPlayerData(lessonSrc, { startRung: 3 });
    let s = createInitialState(custom);
    s = reducePlayerState(s, { type: 'goto', position: 2 }, custom);
    s = reducePlayerState(s, { type: 'typeAttempt', stepIndex: 2, text: 'abc' }, custom);
    s = reducePlayerState(s, { type: 'startOver' }, custom);
    expect(s.rung).toBe(3);
    expect(s.position).toBe(0);
    expect(s.attempts).toEqual({});
    expect(s.visited).toEqual([0]);
  });

  it('isComplete is false until every step index has been visited', () => {
    let s = createInitialState(data);
    expect(isComplete(s, data)).toBe(false);
    s = reducePlayerState(s, { type: 'goto', position: 1 }, data);
    s = reducePlayerState(s, { type: 'goto', position: 2 }, data);
    expect(isComplete(s, data)).toBe(false);
    s = reducePlayerState(s, { type: 'goto', position: 3 }, data);
    expect(isComplete(s, data)).toBe(true);
  });
});
