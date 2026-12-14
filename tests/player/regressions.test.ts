import { describe, expect, it } from 'vitest';
import { buildRungs } from '../../src/core';
import { buildPlayerDataFromLesson, parsePlayerData, toWirePlayerData, escapeJsonForHtml } from '../../src/player/data';
import { createInitialState, mistakeKey, reducePlayerState } from '../../src/player/state';
import { validateSavedState } from '../../src/player/storage';
import { lesson, n, step } from '../helpers';

const pass = { status: 'pass' as const, message: 'Correct.' };

describe('find-the-mistake rung keeps its own attempt', () => {
  const steps = [step('A'), step('B', { wrong: 'bad B', wrongWhy: 'because' }), step('C'), step('D')];
  const data = buildPlayerDataFromLesson(lesson(steps, { extras: ['mistake'] }));
  const mistakeRung = data.rungs.findIndex((r) => r.kind === 'mistake');
  const lastRung = data.rungs.length - 1;

  it('does not leak text, reveals or ratings into a later fade rung', () => {
    let s = createInitialState(data);
    s = reducePlayerState(s, { type: 'setRung', index: mistakeRung }, data);
    s = reducePlayerState(s, { type: 'typeAttempt', stepIndex: mistakeKey(1), text: 'it is wrong' }, data);
    s = reducePlayerState(s, { type: 'reveal', stepIndex: mistakeKey(1) }, data);
    s = reducePlayerState(s, { type: 'selfRate', stepIndex: mistakeKey(1), rating: 'got-it' }, data);
    s = reducePlayerState(s, { type: 'setRung', index: lastRung }, data);

    const fade = s.attempts[1];
    expect(fade).toBeUndefined();
    expect(s.attempts[mistakeKey(1)]).toMatchObject({ text: 'it is wrong', revealed: true, selfRating: 'got-it' });
  });

  it('does not let a fade attempt pre-fill the mistake rung', () => {
    let s = createInitialState(data);
    s = reducePlayerState(s, { type: 'typeAttempt', stepIndex: 1, text: 'my solution' }, data);
    expect(s.attempts[mistakeKey(1)]).toBeUndefined();
  });

  it('mistake keys survive saving and loading', () => {
    let s = createInitialState(data);
    s = reducePlayerState(s, { type: 'typeAttempt', stepIndex: mistakeKey(1), text: 'x' }, data);
    const saved = validateSavedState(
      JSON.parse(JSON.stringify({ v: 1, id: data.id, rung: 0, position: 0, visited: [0], attempts: s.attempts })),
      data,
    );
    expect(saved?.attempts?.[mistakeKey(1)]?.text).toBe('x');
  });

  it('still drops keys that are out of range', () => {
    const saved = validateSavedState(
      { v: 1, id: data.id, rung: 0, position: 0, visited: [], attempts: { '-99': { text: 'a' }, '99': { text: 'b' } } },
      data,
    );
    expect(saved?.attempts).toEqual({});
  });
});

describe('a manual support-level change clears a stale offer', () => {
  const data = buildPlayerDataFromLesson(lesson(n(4)));

  it('removes an open offer so accepting it can never move the student backwards', () => {
    let s = createInitialState(data);
    s = reducePlayerState(s, { type: 'setRung', index: 1 }, data);
    s = reducePlayerState(s, { type: 'recordResult', stepIndex: 3, result: pass }, data);
    s = reducePlayerState(s, { type: 'recordResult', stepIndex: 2, result: pass }, data);
    expect(s.offer).toEqual({ direction: 'up', toRung: 2 });

    s = reducePlayerState(s, { type: 'setRung', index: 4 }, data);
    expect(s.rung).toBe(4);
    expect(s.offer).toBeNull();
    expect(s.streak).toEqual({ correct: 0, misses: 0 });
  });
});

describe('compact rung data embedded in the page', () => {
  it('round-trips every rung exactly, including the shuffled order rung and flawed steps', () => {
    const steps = [step('Top', { pin: true }), ...n(4), step('Flawed', { wrong: 'bad' })];
    const data = buildPlayerDataFromLesson(lesson(steps, { extras: ['mistake', 'order'], seed: 7 }));
    const back = parsePlayerData(escapeJsonForHtml(toWirePlayerData(data)));
    expect(back.rungs).toEqual(data.rungs);
    expect(back).toEqual(data);
  });

  it('still reads pages that embed full rungs', () => {
    const data = buildPlayerDataFromLesson(lesson(n(3)));
    expect(parsePlayerData(JSON.stringify(data))).toEqual(data);
  });

  it('grows roughly linearly with the number of steps instead of with its square', () => {
    const full = (count: number) => JSON.stringify(buildRungs(lesson(n(count)))).length;
    const wire = (count: number) =>
      JSON.stringify(toWirePlayerData(buildPlayerDataFromLesson(lesson(n(count)))).rungs).length;
    // The compact form is far smaller, and the full form is the one that explodes.
    expect(wire(60)).toBeLessThan(full(60) / 4);
    expect(full(60) / full(30)).toBeGreaterThan(3.5);
    expect(wire(60) / wire(30)).toBeLessThan(full(60) / full(30));
  });
});
