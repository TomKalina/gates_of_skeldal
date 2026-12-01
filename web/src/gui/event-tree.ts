export const E_IDLE = 4;
export const E_WATCH = 6;
export const E_KEYBOARD = 10;
export const E_MOUSE = 11;
export const E_TIMER = 12;

export interface EvMsg {
  msg: number;
}

export type EvProc<M extends EvMsg> = (msg: M) => void;

interface EventPoint<M extends EvMsg> {
  proc: EvProc<M>;
  open: boolean;
  calls: number;
  dead: boolean;
}

interface EventLoop {
  tail: () => void;
  resume: (() => void) | null;
}

export class EventTree<M extends EvMsg> {
  private readonly lists = new Map<number, EventPoint<M>[]>();
  private readonly loops: EventLoop[] = [];
  private current: EventPoint<M> | null = null;
  exitWait = false;

  add(code: number, proc: EvProc<M>): void {
    let list = this.lists.get(code);
    if (!list) {
      list = [];
      this.lists.set(code, list);
    }
    if (list.some((p) => p.proc === proc && !p.dead)) return;
    list.unshift({ proc, open: true, calls: 0, dead: false });
  }

  remove(code: number, proc: EvProc<M>): void {
    const list = this.lists.get(code);
    const p = list?.find((q) => q.proc === proc && !q.dead);
    if (!list || !p) return;
    p.dead = true;
    if (!p.calls) list.splice(list.indexOf(p), 1);
  }

  has(code: number, proc: EvProc<M>): boolean {
    return this.lists.get(code)?.some((p) => p.proc === proc && !p.dead) ?? false;
  }

  zavora(): () => void {
    const p = this.current;
    return () => {
      if (p) p.open = true;
    };
  }

  send(msg: M): void {
    const list = this.lists.get(msg.msg);
    if (list) this.run(list, msg, list[0]);
  }

  private run(list: EventPoint<M>[], msg: M, p: EventPoint<M> | undefined): void {
    while (p) {
      if (p.dead || !p.open) {
        p = list[list.indexOf(p) + 1];
        continue;
      }
      const point = p;
      point.open = false;
      point.calls++;
      const depth = this.loops.length;
      const cpy = { ...msg };
      const saved = this.current;
      this.current = point;
      point.proc(cpy);
      this.current = saved;
      if (this.loops.length > depth) {
        const loop = this.loops[depth]!;
        const inner = loop.resume;
        loop.resume = () => {
          inner?.();
          const next = this.finish(list, point, cpy);
          if (cpy.msg !== -1) this.run(list, msg, next);
        };
        return;
      }
      const next = this.finish(list, point, cpy);
      if (cpy.msg === -1) return;
      p = next;
    }
  }

  private finish(list: EventPoint<M>[], p: EventPoint<M>, cpy: M): EventPoint<M> | undefined {
    const next = list[list.indexOf(p) + 1];
    p.calls--;
    p.open = true;
    if (cpy.msg === -2) p.dead = true;
    if (p.dead && !p.calls) list.splice(list.indexOf(p), 1);
    return next;
  }

  escape(tail: () => void): void {
    this.exitWait = false;
    this.loops.push({ tail, resume: null });
  }

  terminate(): void {
    this.exitWait = true;
  }

  loopDepth(): number {
    return this.loops.length;
  }

  poll(idle: M): void {
    this.send({ ...idle });
    while (this.exitWait && this.loops.length) {
      const loop = this.loops.pop()!;
      this.exitWait = false;
      const depth = this.loops.length;
      loop.tail();
      if (this.loops.length > depth) {
        const inner = this.loops[depth]!;
        const first = inner.resume;
        const second = loop.resume;
        inner.resume = () => {
          first?.();
          second?.();
        };
      } else loop.resume?.();
      this.send({ ...idle });
    }
  }
}
