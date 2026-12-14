import { describe, expect, it } from 'vitest';
import { updatePacing } from '../../src/player/adaptive';
import { buildPlayerData } from '../../src/player/data';
import { createInitialState, reducePlayerState } from '../../src/player/state';

const src = `@title Pacing test
@extra mistake
@extra order
@problem
Test pacing rules.

@step S1
@wrong bad1
@check answer 1
@work
step one

@step S2
@check answer 2
@work
step two

@step S3
@check answer 3
@work
step three

@step S4
@check answer 4
@work
step four
`;

// Rungs: 0=worked, 1=mistake, 2=order, 3=fade(1), 4=fade(2), 5=fade(3), 6=fade(4)
describe('adaptive pacing', () => {
  const data = buildPlayerData(src, { startRung: 3 });

  it('offers one rung up after two consecutive correct results', () => {
    let s = createInitialState(data);
    s = updatePacing(s, { stepIndex: 0, correct: true }, data);
    expect(s.offer).toBeNull();
    s = updatePacing(s, { stepIndex: 1, correct: true }, data);
    expect(s.offer).toEqual({ direction: 'up', toRung: 4 });
    expect(s.streak).toEqual({ correct: 0, misses: 0 });
  });

  it('offers one rung down after two consecutive misses and skips mistake/order rungs', () => {
    let s = createInitialState(data); // starts at rung 3 (first fade rung)
    s = updatePacing(s, { stepIndex: 0, correct: false }, data);
    s = updatePacing(s, { stepIndex: 1, correct: false }, data);
    // Should skip rungs 2 (order) and 1 (mistake) and offer rung 0 (worked)!
    expect(s.offer).toEqual({ direction: 'down', toRung: 0 });
  });

  it('skips mistake and order rungs when offering up from worked rung', () => {
    const fromWorked = buildPlayerData(src, { startRung: 0 });
    let s = createInitialState(fromWorked);
    s = updatePacing(s, { stepIndex: 0, correct: true }, fromWorked);
    s = updatePacing(s, { stepIndex: 1, correct: true }, fromWorked);
    expect(s.offer).toEqual({ direction: 'up', toRung: 3 });
  });

  it('gives no offer on mixed results', () => {
    let s = createInitialState(data);
    s = updatePacing(s, { stepIndex: 0, correct: true }, data);
    s = updatePacing(s, { stepIndex: 1, correct: false }, data);
    s = updatePacing(s, { stepIndex: 2, correct: true }, data);
    expect(s.offer).toBeNull();
  });

  it('gives no offer at the top or bottom of the ladder', () => {
    const topData = buildPlayerData(src, { startRung: 6 });
    let top = createInitialState(topData);
    top = updatePacing(top, { stepIndex: 0, correct: true }, topData);
    top = updatePacing(top, { stepIndex: 1, correct: true }, topData);
    expect(top.offer).toBeNull();

    const botData = buildPlayerData(src, { startRung: 0 });
    let bot = createInitialState(botData);
    bot = updatePacing(bot, { stepIndex: 0, correct: false }, botData);
    bot = updatePacing(bot, { stepIndex: 1, correct: false }, botData);
    expect(bot.offer).toBeNull();
  });

  it('suppresses the next offer for at least two further results after dismissal', () => {
    let s = createInitialState(data);
    s = updatePacing(s, { stepIndex: 0, correct: true }, data);
    s = updatePacing(s, { stepIndex: 1, correct: true }, data);
    expect(s.offer).not.toBeNull();

    s = reducePlayerState(s, { type: 'dismissOffer' }, data);
    expect(s.offer).toBeNull();

    // 1st further result -> no offer
    s = updatePacing(s, { stepIndex: 2, correct: true }, data);
    expect(s.offer).toBeNull();
    // 2nd further result -> offer allowed again
    s = updatePacing(s, { stepIndex: 3, correct: true }, data);
    expect(s.offer).toEqual({ direction: 'up', toRung: 4 });
  });

  it('counts repeated clicks on the same step in a row only once', () => {
    let s = createInitialState(data);
    s = updatePacing(s, { stepIndex: 0, correct: true }, data);
    s = updatePacing(s, { stepIndex: 0, correct: true }, data);
    s = updatePacing(s, { stepIndex: 0, correct: true }, data);
    expect(s.offer).toBeNull();
    expect(s.streak.correct).toBe(1);
  });

  it('does not count error check results toward streaks', () => {
    let s = createInitialState(data);
    s = reducePlayerState(
      s,
      { type: 'recordResult', stepIndex: 0, result: { status: 'pass', message: 'Correct.' } },
      data,
    );
    s = reducePlayerState(
      s,
      { type: 'recordResult', stepIndex: 1, result: { status: 'error', message: 'Error.' } },
      data,
    );
    expect(s.streak.correct).toBe(1);
    expect(s.offer).toBeNull();
  });

  it('never offers when adaptiveEnabled is false', () => {
    const off = buildPlayerData(src, { startRung: 3, adaptiveEnabled: false });
    let s = createInitialState(off);
    s = updatePacing(s, { stepIndex: 0, correct: true }, off);
    s = updatePacing(s, { stepIndex: 1, correct: true }, off);
    expect(s.offer).toBeNull();
  });

  it('acceptOffer moves exactly one rung and clears the offer', () => {
    let s = createInitialState(data);
    s = updatePacing(s, { stepIndex: 0, correct: true }, data);
    s = updatePacing(s, { stepIndex: 1, correct: true }, data);
    s = reducePlayerState(s, { type: 'acceptOffer' }, data);
    expect(s.rung).toBe(4);
    expect(s.offer).toBeNull();
  });
});
