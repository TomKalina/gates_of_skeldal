import { describe, expect, it } from 'vitest';
import { addToTimer, createTimerTree, deleteFromTimer, findTimer, holdTimer, timerIds, timming, userTimer } from './timer-tree';

describe('timer tree', () => {
  it('runs the newest timer first within a tick like timming', () => {
    const t = createTimerTree();
    const log: string[] = [];
    addToTimer(t, 1, 2, -1, () => log.push('a'));
    addToTimer(t, 2, 2, -1, () => log.push('b'));
    timming(t, 1);
    expect(log).toEqual([]);
    timming(t, 1);
    expect(log).toEqual(['b', 'a']);
    expect(timerIds(t)).toEqual([2, 1]);
  });

  it('fires each timer at most once for a multi-tick catch-up', () => {
    const t = createTimerTree();
    let n = 0;
    addToTimer(t, 1, 2, -1, () => n++);
    timming(t, 7);
    expect(n).toBe(1);
    expect(findTimer(t, 1)!.counter).toBe(2);
  });

  it('removes a one-shot timer after its call and keeps the rest running', () => {
    const t = createTimerTree();
    const log: number[] = [];
    addToTimer(t, 1, 1, -1, () => log.push(1));
    addToTimer(t, 5, 3, 1, () => log.push(5));
    for (let i = 0; i < 4; i++) timming(t, 1);
    expect(log).toEqual([1, 1, 5, 1, 1]);
    expect(timerIds(t)).toEqual([1]);
  });

  it('decrements the timer before a removed one-shot twice in that tick, like the original loop', () => {
    const t = createTimerTree();
    addToTimer(t, 1, 10, -1, () => undefined);
    addToTimer(t, 2, 1, 1, () => undefined);
    addToTimer(t, 3, 10, -1, () => undefined);
    timming(t, 1);
    expect(timerIds(t)).toEqual([3, 1]);
    expect(findTimer(t, 3)!.counter).toBe(8);
    expect(findTimer(t, 1)!.counter).toBe(9);
  });

  it('holds and releases a timer', () => {
    const t = createTimerTree();
    let n = 0;
    addToTimer(t, 1, 1, -1, () => n++);
    holdTimer(t, 1, true);
    for (let i = 0; i < 5; i++) timming(t, 1);
    expect(n).toBe(0);
    holdTimer(t, 1, false);
    timming(t, 1);
    expect(n).toBe(1);
  });

  it('defers deleting a running timer until its next due tick', () => {
    const t = createTimerTree();
    let n = 0;
    addToTimer(t, 1, 1, -1, () => {
      n++;
      deleteFromTimer(t, 1);
    });
    timming(t, 1);
    expect(n).toBe(1);
    expect(timerIds(t)).toEqual([]);
  });

  it('counts ticks from the clock and caps the catch-up like user_timer', () => {
    const t = createTimerTree();
    expect(userTimer(t, 3, 25)).toBe(3);
    expect(userTimer(t, 3, 25)).toBe(0);
    expect(userTimer(t, 100, 25)).toBe(25);
    expect(t.lastValue).toBe(100);
  });
});
