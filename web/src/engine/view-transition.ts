export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TransitionBlit {
  source: 'old' | 'new';
  from: Rect;
  to: Rect;
  alpha: number;
}

export type TransitionKind = 'walk' | 'turn';

const VIEW: Rect = { x: 0, y: 0, w: 640, h: 360 };
const WALK_TARGET: Rect = { x: 90, y: 31, w: 460, h: 270 };
const TURN_BORDER = 90;
const TIMER_MS = 25;
const PHASE_TICKS = 5;

function cRound(v: number): number {
  return Math.sign(v) * Math.round(Math.abs(v));
}

function lerp(beg: number, end: number, phase: number): number {
  return beg + cRound((end - beg) * phase);
}

function lerpRect(beg: Rect, end: Rect, phase: number): Rect {
  return { x: lerp(beg.x, end.x, phase), y: lerp(beg.y, end.y, phase), w: lerp(beg.w, end.w, phase), h: lerp(beg.h, end.h, phase) };
}

export function transitionPhase(elapsedMs: number, maxTicks = PHASE_TICKS): number {
  return Math.min(1, Math.floor(elapsedMs / TIMER_MS) / maxTicks);
}

export function walkBlits(phase: number): TransitionBlit[] {
  phase = Math.max(-1, Math.min(1, phase));
  const full: TransitionBlit = { source: 'new', from: VIEW, to: VIEW, alpha: 1 };
  if (phase >= 0) {
    return [
      full,
      { source: 'old', from: lerpRect(VIEW, WALK_TARGET, phase), to: VIEW, alpha: 1 },
      { source: 'new', from: VIEW, to: lerpRect(WALK_TARGET, VIEW, phase), alpha: phase },
    ];
  }
  const g = 1 + phase;
  return [
    full,
    { source: 'new', from: lerpRect(VIEW, WALK_TARGET, g), to: VIEW, alpha: 1 },
    { source: 'old', from: VIEW, to: lerpRect(WALK_TARGET, VIEW, g), alpha: g },
  ];
}

function cropRects(primary: Rect, secondary: Rect): void {
  if (primary.x < 0) {
    secondary.x -= Math.trunc((primary.x * 2) / 3);
    secondary.w += Math.trunc((primary.x * 2) / 3);
    primary.w += primary.x;
    primary.x = 0;
  }
  const extra = VIEW.w - (primary.x + primary.w);
  if (extra < 0) {
    primary.w += extra;
    secondary.w += Math.trunc((extra * 2) / 3);
  }
}

export function turnBlits(phase: number): TransitionBlit[] {
  phase = Math.max(-1, Math.min(1, phase));
  if (phase === 0) return [{ source: 'old', from: VIEW, to: VIEW, alpha: 1 }];
  const width = VIEW.w - 2 * TURN_BORDER;
  const visibleFrom: Rect = { ...VIEW };
  const hiddenFrom: Rect = { ...VIEW };
  if (phase > 0) hiddenFrom.x = TURN_BORDER;
  else visibleFrom.x = TURN_BORDER;
  visibleFrom.w -= TURN_BORDER;
  hiddenFrom.w -= TURN_BORDER;
  const visibleWhere: Rect = { ...visibleFrom };
  const hiddenWhere: Rect = { ...hiddenFrom };
  let xsep = TURN_BORDER + cRound(width * Math.abs(phase));
  if (phase > 0) {
    xsep = VIEW.w - xsep;
    hiddenWhere.x = xsep;
    visibleWhere.x = xsep - visibleWhere.w;
  } else {
    hiddenWhere.x = xsep - visibleWhere.w;
    visibleWhere.x = xsep;
  }
  cropRects(visibleWhere, visibleFrom);
  cropRects(hiddenWhere, hiddenFrom);
  const adjw = Math.trunc(hiddenFrom.w / (1 + 2 * Math.abs(phase)));
  if (phase < 0) hiddenFrom.x += adjw;
  hiddenFrom.w -= adjw;
  return [
    { source: 'new', from: VIEW, to: VIEW, alpha: 1 },
    { source: 'old', from: visibleFrom, to: visibleWhere, alpha: 1 },
    { source: 'new', from: hiddenFrom, to: hiddenWhere, alpha: 1 },
  ];
}

export function transitionBlits(kind: TransitionKind, phase: number): TransitionBlit[] {
  return kind === 'walk' ? walkBlits(phase) : turnBlits(phase);
}
