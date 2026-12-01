import { describe, expect, it } from 'vitest';
import { mergeMsEvent } from './dom-input';
import { MS_EVENT_MOUSE_LPRESS, MS_EVENT_MOUSE_LRELEASE, MS_EVENT_MOUSE_MOVE } from './gui';

describe('mergeMsEvent', () => {
  it('starts a new event when nothing is pending', () => {
    const ev = { eventType: MS_EVENT_MOUSE_MOVE, x: 3, y: 4, tl1: false, tl2: false, tl3: false };
    expect(mergeMsEvent(null, ev)).toBe(ev);
  });

  it('ors the event bits of one poll and keeps the latest position and buttons', () => {
    const move = { eventType: MS_EVENT_MOUSE_MOVE, x: 10, y: 20, tl1: false, tl2: false, tl3: false };
    const press = mergeMsEvent(move, { eventType: MS_EVENT_MOUSE_LPRESS, x: 11, y: 21, tl1: true, tl2: false, tl3: false });
    const release = mergeMsEvent(press, { eventType: MS_EVENT_MOUSE_LRELEASE, x: 12, y: 22, tl1: false, tl2: false, tl3: false });
    expect(release).toEqual({ eventType: MS_EVENT_MOUSE_MOVE | MS_EVENT_MOUSE_LPRESS | MS_EVENT_MOUSE_LRELEASE, x: 12, y: 22, tl1: false, tl2: false, tl3: false });
  });
});
