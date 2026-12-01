import { describe, expect, it } from 'vitest';
import { transitionPhase, turnBlits, walkBlits } from './view-transition';

describe('transitionPhase', () => {
  it('advances in 25 ms timer steps over five ticks', () => {
    expect(transitionPhase(0)).toBe(0);
    expect(transitionPhase(49)).toBe(0.2);
    expect(transitionPhase(125)).toBe(1);
    expect(transitionPhase(500)).toBe(1);
  });
});

describe('walkBlits', () => {
  it('starts on the old view and ends on the new one when walking forward', () => {
    expect(walkBlits(0)[1]).toEqual({ source: 'old', from: { x: 0, y: 0, w: 640, h: 360 }, to: { x: 0, y: 0, w: 640, h: 360 }, alpha: 1 });
    expect(walkBlits(1)[2]).toEqual({ source: 'new', from: { x: 0, y: 0, w: 640, h: 360 }, to: { x: 0, y: 0, w: 640, h: 360 }, alpha: 1 });
  });

  it('zooms into the centre rect halfway', () => {
    expect(walkBlits(0.5)[1]!.from).toEqual({ x: 45, y: 16, w: 550, h: 315 });
  });

  it('zooms out of the new view when walking backward', () => {
    const blits = walkBlits(-1);
    expect(blits[1]).toMatchObject({ source: 'new', from: { x: 0, y: 0, w: 640, h: 360 } });
    expect(blits[2]!.alpha).toBe(0);
  });
});

describe('turnBlits', () => {
  it('keeps the old view at phase 0', () => {
    expect(turnBlits(0)).toEqual([{ source: 'old', from: { x: 0, y: 0, w: 640, h: 360 }, to: { x: 0, y: 0, w: 640, h: 360 }, alpha: 1 }]);
  });

  it('slides the new view in from the right when turning right', () => {
    const [, old, fresh] = turnBlits(0.5);
    expect(fresh!.to.x).toBe(320);
    expect(old!.to.x + old!.to.w).toBeLessThanOrEqual(320);
  });

  it('slides the new view in from the left when turning left', () => {
    const [, old, fresh] = turnBlits(-0.5);
    expect(old!.to.x).toBe(320);
    expect(fresh!.to.x).toBe(0);
  });
});
