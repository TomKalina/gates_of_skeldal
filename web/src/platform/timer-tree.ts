export interface TheTimer {
  id: number;
  counter: number;
  countMax: number;
  calls: number;
  proc: (t: TheTimer) => void;
  zavora: boolean;
  next: TheTimer | null;
  userdata: number[];
}

export interface TimerTree {
  head: TheTimer;
  lastValue: number;
}

export const TM_BACK_MUSIC = 1;
export const TM_SCENE = 2;
export const TM_FAST_TIMER = 3;
export const TM_BOTT_MESSAGE = 5;
export const TM_FLY = 6;
export const TM_CLEAR_ZASAHY = 7;
export const TM_REGEN = 8;
export const TM_SCENE2 = 10;
export const TM_CHECKBOX = 13;
export const TM_FLETNA = 14;
export const TM_DELAIER = 15;
export const TM_VZPLANUTI = 16;

function node(id: number, delay: number, maxcall: number, proc: (t: TheTimer) => void): TheTimer {
  return { id, counter: delay, countMax: delay, calls: maxcall, proc, zavora: true, next: null, userdata: [] };
}

export function createTimerTree(): TimerTree {
  const head = node(0, 0, 0, () => undefined);
  head.zavora = false;
  return { head, lastValue: 0 };
}

export function addToTimer(tree: TimerTree, id: number, delay: number, maxcall: number, proc: (t: TheTimer) => void): TheTimer {
  const q = node(id, delay, maxcall, proc);
  q.next = tree.head.next;
  tree.head.next = q;
  return q;
}

export function deleteFromTimer(tree: TimerTree, id: number): void {
  let p = tree.head;
  let q = p.next;
  while (q !== null) {
    if (q.id === id) {
      if (q.zavora) {
        p.next = q.next;
        q = p;
      } else {
        q.calls = -2;
        q.counter = 1;
      }
    }
    p = q;
    q = q.next;
  }
}

export function findTimer(tree: TimerTree, id: number): TheTimer | null {
  let p = tree.head.next;
  while (p !== null && p.id !== id) p = p.next;
  return p;
}

export function holdTimer(tree: TimerTree, id: number, hld: boolean): void {
  const q = findTimer(tree, id);
  if (q) q.counter = 1 - ((hld ? 1 : 0) << 1);
}

export function timerIds(tree: TimerTree): number[] {
  const ids: number[] = [];
  for (let p = tree.head.next; p; p = p.next) ids.push(p.id);
  return ids;
}

export function timming(tree: TimerTree, j: number): void {
  for (let i = 0; i < j; i++) {
    let p: TheTimer | null = tree.head;
    let q: TheTimer | null = p.next;
    while (q !== null) {
      p = q.next;
      if (!--q.counter) {
        if (q.zavora && i === j - 1) {
          q.zavora = false;
          if (q.calls !== -2) q.proc(q);
          p = q.next;
          q.zavora = true;
          q.counter = q.countMax;
          if (q.calls !== -1) {
            if (--q.calls < 1) {
              let pred: TheTimer = tree.head;
              while (pred.next !== q && pred.next !== null) pred = pred.next;
              pred.next = q.next;
              q = pred;
              p = pred;
            }
          }
        } else {
          q.counter = 1;
        }
      }
      if (q.next !== p && q !== p) {
        let z: TheTimer = tree.head;
        while (z.next !== p && z.next !== null) z = z.next;
        if (z.next === null) return;
      }
      q = p;
    }
  }
}

export function userTimer(tree: TimerTree, value: number, maxTicks: number): number {
  let x = value - tree.lastValue;
  tree.lastValue += x;
  x = Math.min(maxTicks, x);
  return x;
}
