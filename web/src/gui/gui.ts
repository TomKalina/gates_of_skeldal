import type { BitmapFont, FontColors } from '../gfx/bitmap-font';
import { bar32, drawBorder, type Ctl3d } from './primitives';
import { E_IDLE, E_KEYBOARD, E_MOUSE, E_TIMER, EventTree, type EvMsg } from './event-tree';

export const E_GET_FOCUS = 52;
export const E_LOST_FOCUS = 53;
export const E_CHANGE = 55;
export const E_CURSOR_TICK = 56;
export const CURSOR_SPEED = 5;
export const MINSIZX = 60;
export const MINSIZY = 40;
export const SCR_WIDTH_X = 640;
export const SCR_WIDTH_Y = 480;

export const MS_EVENT_MOUSE_MOVE = 1;
export const MS_EVENT_MOUSE_LPRESS = 2;
export const MS_EVENT_MOUSE_LRELEASE = 4;
export const MS_EVENT_MOUSE_RPRESS = 8;
export const MS_EVENT_MOUSE_RRELEASE = 16;
export const MS_EVENT_MOUSE_MPRESS = 32;
export const MS_EVENT_MOUSE_MRELEASE = 64;

export interface MsEvent {
  eventType: number;
  x: number;
  y: number;
  tl1: boolean;
  tl2: boolean;
  tl3: boolean;
}

export interface GuiMsg extends EvMsg {
  ms?: MsEvent;
  key?: number;
  text?: string;
}

export type GuiEventProc = (msg: GuiMsg, o: GuiObject) => void;
export type GuiDrawProc = (gui: Gui, x1: number, y1: number, x2: number, y2: number, o: GuiObject) => void;

export interface GuiObject {
  gui: Gui;
  x: number;
  y: number;
  xs: number;
  ys: number;
  border3d: Ctl3d;
  color: number;
  id: number;
  align: number;
  enabled: boolean;
  locx: number;
  locy: number;
  datasize: number;
  data: number | string;
  fColor: FontColors;
  font: BitmapFont | null;
  userptr: unknown;
  callDraw: GuiDrawProc;
  callEvent: GuiEventProc | null;
  callDone: (o: GuiObject) => void;
  onEvent: GuiEventProc;
  onEnter: () => void;
  onExit: () => void;
  onChange: () => void;
  drawError: boolean;
  seq: number;
  xors: { x: number; y: number; xs: number; ys: number }[];
}

export interface GuiObjectClass {
  init?: (o: GuiObject, ...args: unknown[]) => void;
  draw?: GuiDrawProc;
  event?: GuiEventProc;
  done?: (o: GuiObject) => void;
  datasize?: number;
}

export interface GuiWindow {
  x: number;
  y: number;
  xs: number;
  ys: number;
  border3d: Ctl3d;
  color: number;
  objects: GuiObject[];
  idlist: GuiObject[];
  id: number;
  modal: boolean;
  drawEvent: (gui: Gui, w: GuiWindow) => void;
  covered: boolean;
  coverSeq: number;
  tag: string;
}

export const NONE_BORDER: Ctl3d = { light: 0, shadow: 0, bsize: 0, ctldef: 0 };

function empty(): void {}

export function flatColor(color: number): FontColors {
  return [0xffff, color, color, color, color, color, color];
}

export function drawClWindow(gui: Gui, w: GuiWindow): void {
  bar32(gui.ctx, w.x, w.y, w.x + w.xs, w.y + w.ys, w.color);
  drawBorder(gui.ctx, w.x, w.y, w.xs, w.ys, w.border3d);
}

export function disableBar(ctx: CanvasRenderingContext2D, x: number, y: number, xs: number, ys: number, color: number): void {
  if (xs < 0 || ys < 0) return;
  const img = ctx.getImageData(x, y, xs + 1, ys + 1);
  const c = color & 0x7bde;
  for (let at = 0; at < img.data.length; at += 4) {
    let v = ((img.data[at]! >> 3) << 10) | ((img.data[at + 1]! >> 3) << 5) | (img.data[at + 2]! >> 3);
    v = ((v & 0x7bde) + c) >> 1;
    v = ((v & 0x7bde) + c) >> 1;
    const r = (v >> 10) & 31;
    const g = (v >> 5) & 31;
    const b = v & 31;
    img.data[at] = (r << 3) | (r >> 2);
    img.data[at + 1] = (g << 3) | (g >> 2);
    img.data[at + 2] = (b << 3) | (b >> 2);
  }
  ctx.putImageData(img, x, y);
}

export function xorRect(ctx: CanvasRenderingContext2D, x: number, y: number, xs: number, ys: number): void {
  if (x < 0) x = 0;
  if (y < 0) y = 0;
  if (x + xs >= SCR_WIDTH_X) xs = SCR_WIDTH_X - x - 1;
  if (y + ys >= SCR_WIDTH_Y) ys = SCR_WIDTH_Y - y - 1;
  const mask = new Map<number, number>();
  const flip = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= SCR_WIDTH_X || py >= SCR_WIDTH_Y) return;
    const k = py * SCR_WIDTH_X + px;
    mask.set(k, (mask.get(k) ?? 0) ^ 1);
  };
  const hor = (x1: number, yy: number, x2: number) => {
    let i = x1;
    for (; i < x2; i += 2) {
      flip(i, yy);
      flip(i + 1, yy);
    }
    if (i === x2) flip(i, yy);
  };
  const ver = (xx: number, y1: number, y2: number) => {
    for (let i = y1; i <= y2; i++) flip(xx, i);
  };
  hor(x, y, x + xs);
  ver(x, y, y + ys);
  if (xs && ys) {
    hor(x, y + ys, x + xs);
    ver(x + xs, y, y + ys);
  }
  for (const [k, v] of mask) {
    if (!v) continue;
    const px = k % SCR_WIDTH_X;
    const py = Math.floor(k / SCR_WIDTH_X);
    const img = ctx.getImageData(px, py, 1, 1);
    img.data[0] = 255 - img.data[0]!;
    img.data[1] = 255 - img.data[1]!;
    img.data[2] = 255 - img.data[2]!;
    ctx.putImageData(img, px, py);
  }
}

export class Gui {
  readonly tree = new EventTree<GuiMsg>();
  desktop: GuiWindow[] = [];
  waktual: GuiWindow | null = null;
  oAktual: GuiObject | null = null;
  defaultFont: BitmapFont | null = null;
  fDefault: FontColors = [0, 0, 0, 0, 0, 0, 0];
  private changeFlag = false;
  private fCancelEvent = false;
  private cursorTick = CURSOR_SPEED;
  private idCounter = 0;
  private seq = 0;
  inputCursor = 0;
  inputSave = '';
  inputClear = false;
  readonly doItEventsProc = (msg: GuiMsg): void => this.doItEvents(msg);

  constructor(public ctx: CanvasRenderingContext2D) {
    this.tree.add(E_MOUSE, this.doItEventsProc);
    this.tree.add(E_KEYBOARD, this.doItEventsProc);
    this.tree.add(E_CHANGE, this.doItEventsProc);
    this.tree.add(E_TIMER, this.doItEventsProc);
    this.desktopAddWindow(this.createWindow(0, 0, 0, 0, 0, NONE_BORDER));
  }

  createWindow(x: number, y: number, xs: number, ys: number, color: number, okraj: Ctl3d): GuiWindow {
    const w: GuiWindow = { x, y, xs, ys, color, border3d: { ...okraj }, objects: [], idlist: [], id: 0, modal: false, drawEvent: drawClWindow, covered: false, coverSeq: 0, tag: '' };
    this.checkWindow(w);
    return w;
  }

  checkWindow(w: GuiWindow): void {
    const b = w.border3d.bsize;
    if (w.x <= b) w.x = b;
    if (w.y <= b) w.y = b;
    if (w.x >= SCR_WIDTH_X - b - w.xs) w.x = SCR_WIDTH_X - b - w.xs - 1;
    if (w.y >= SCR_WIDTH_Y - b - w.ys) w.y = SCR_WIDTH_Y - b - w.ys - 1;
  }

  private sendLost(): boolean {
    const o = this.oAktual;
    if (o) {
      o.onExit();
      if (this.fCancelEvent) return true;
      this.callEvent(o, { msg: E_LOST_FOCUS });
      this.oAktual = null;
    }
    return false;
  }

  selectWindow(id: number): void {
    const wa = this.waktual;
    if (!wa || wa.id === id || wa.modal) return;
    if (this.sendLost()) return;
    const p = this.desktop.find((w) => w.id === id);
    if (!p) return;
    this.desktop.splice(this.desktop.indexOf(p), 1);
    this.desktop.splice(this.desktop.indexOf(wa) + 1, 0, p);
    this.waktual = p;
    this.oAktual = null;
  }

  desktopAddWindow(w: GuiWindow): number {
    w.id = this.idCounter++;
    if (!this.desktop.length) {
      this.desktop.push(w);
      this.waktual = w;
    } else {
      const o = this.oAktual;
      if (o) {
        o.onExit();
        this.callEvent(o, { msg: E_LOST_FOCUS });
      }
      this.desktop.splice(this.desktop.indexOf(this.waktual!) + 1, 0, w);
      this.waktual = w;
    }
    this.oAktual = null;
    return w.id;
  }

  findWindow(id: number): GuiWindow | null {
    return this.desktop.find((w) => w.id === id) ?? null;
  }

  absoluteWindow(w: GuiWindow, o: GuiObject): { x: number; y: number } {
    const y = o.align === 2 || o.align === 3 ? w.y + w.ys - (o.y + o.ys) : o.y + w.y;
    const x = o.align === 1 || o.align === 2 ? w.x + w.xs - (o.x + o.xs) : o.x + w.x;
    return { x, y };
  }

  private paintObject(w: GuiWindow, o: GuiObject): void {
    if (o.drawError) return;
    o.drawError = true;
    const { x, y } = this.absoluteWindow(w, o);
    o.locx = x;
    o.locy = y;
    if (o.xs < 1 || o.ys < 1) {
      o.drawError = false;
      return;
    }
    drawBorder(this.ctx, x, y, o.xs, o.ys, o.border3d);
    o.callDraw(this, x, y, x + o.xs, y + o.ys, o);
    if (!o.enabled) disableBar(this.ctx, x, y, o.xs, o.ys, o.color);
    o.drawError = false;
  }

  drawObject(w: GuiWindow, o: GuiObject): void {
    o.seq = ++this.seq;
    o.xors = [];
    this.paintObject(w, o);
  }

  redrawObject(o: GuiObject): void {
    if (this.waktual) this.drawObject(this.waktual, o);
  }

  redrawWindow(): void {
    const w = this.waktual;
    if (!w) return;
    w.covered = false;
    w.drawEvent(this, w);
    for (const o of w.objects) this.drawObject(w, o);
  }

  xorRectangle(o: GuiObject, x: number, y: number, xs: number, ys: number): void {
    const i = o.xors.findIndex((r) => r.x === x && r.y === y && r.xs === xs && r.ys === ys);
    if (i >= 0) o.xors.splice(i, 1);
    else o.xors.push({ x, y, xs, ys });
    xorRect(this.ctx, x, y, xs, ys);
  }

  cover(w: GuiWindow): void {
    w.covered = true;
    w.coverSeq = this.seq;
    for (const o of w.objects) o.xors = [];
  }

  coverAll(): void {
    for (const w of this.desktop) if (w.xs || w.ys || w.objects.length) this.cover(w);
  }

  paint(tag: string): void {
    for (const w of this.desktop) {
      if (w.xs === 0 && w.ys === 0 && !w.objects.length) continue;
      if (!w.tag) w.tag = tag;
      else if (w.tag !== tag) {
        this.cover(w);
        w.tag = tag;
      }
      if (!w.covered) w.drawEvent(this, w);
      for (const o of w.objects) {
        if (!w.covered || o.seq > w.coverSeq) this.paintObject(w, o);
        for (const r of o.xors) xorRect(this.ctx, r.x, r.y, r.xs, r.ys);
      }
    }
  }

  define(id: number, x: number, y: number, xs: number, ys: number, align: number, cls: GuiObjectClass, ...args: unknown[]): GuiObject {
    const w = this.waktual!;
    const o: GuiObject = {
      gui: this,
      x, y, xs, ys, id, align,
      border3d: { ...NONE_BORDER },
      color: w.color,
      enabled: true,
      locx: 0,
      locy: 0,
      datasize: cls.datasize ?? 0,
      data: 0,
      fColor: [...this.fDefault],
      font: this.defaultFont,
      userptr: null,
      callDraw: cls.draw ?? empty,
      callEvent: cls.event ?? null,
      callDone: cls.done ?? empty,
      onEvent: empty,
      onEnter: empty,
      onExit: empty,
      onChange: empty,
      drawError: false,
      seq: 0,
      xors: [],
    };
    cls.init?.(o, ...args);
    w.objects.push(o);
    const l = w.idlist;
    if (!l.length) l.push(o);
    else if (l[0]!.id > id) l.unshift(o);
    else {
      let q = 0;
      while (q + 1 < l.length && l[q + 1]!.id < id) q++;
      l.splice(q + 1, 0, o);
    }
    return o;
  }

  get oEnd(): GuiObject {
    const objs = this.waktual!.objects;
    return objs[objs.length - 1]!;
  }

  property(ctl: Ctl3d | null, font: BitmapFont | null, fcolor: FontColors | null, color: number): void {
    const o = this.oEnd;
    if (ctl) o.border3d = { ...ctl };
    if (font) o.font = font;
    if (fcolor) o.fColor = [...fcolor];
    if (color !== 0xffff) o.color = color;
  }

  setFont(font: BitmapFont, colors: FontColors): void {
    this.defaultFont = font;
    this.fDefault = [...colors];
  }

  aktivateWindow(ms: MsEvent): void {
    if (ms.eventType === 1) return;
    let q: GuiWindow | null = null;
    for (const p of this.desktop) if (ms.x >= p.x && ms.x <= p.x + p.xs && ms.y >= p.y && ms.y <= p.y + p.ys) q = p;
    if (!q) return;
    if (q !== this.waktual) {
      this.selectWindow(q.id);
      this.redrawWindow();
    }
  }

  closeWindow(w: GuiWindow): void {
    if (this.waktual === w && this.sendLost()) return;
    if (w === this.waktual && w !== this.desktop[0]) {
      const p = this.desktop[this.desktop.indexOf(w) - 1]!;
      w.modal = false;
      this.selectWindow(p.id);
    }
    const i = this.desktop.indexOf(w);
    if (i >= 0) this.desktop.splice(i, 1);
    if (!this.desktop.length) this.waktual = null;
    for (const o of w.objects) o.callDone(o);
    w.objects = [];
    w.idlist = [];
    if (!this.desktop.length) this.tree.terminate();
  }

  closeCurrent(): void {
    if (this.waktual) this.closeWindow(this.waktual);
  }

  mouseInObject(ms: MsEvent, o: GuiObject, w: GuiWindow): boolean {
    const { x, y } = this.absoluteWindow(w, o);
    return ms.x >= x && ms.x <= x + o.xs && ms.y >= y && ms.y <= y + o.ys;
  }

  private getLastId(): GuiObject | null {
    const l = this.waktual!.idlist;
    return l[l.length - 1] ?? null;
  }

  private getNextId(o: GuiObject | null): GuiObject | null {
    const l = this.waktual!.idlist;
    let i = o ? l.indexOf(o) : -1;
    if (i < 0) return null;
    for (;;) {
      i = (i + 1) % l.length;
      const p = l[i]!;
      if (p.enabled && p.callEvent) return p;
    }
  }

  private getPrevId(o: GuiObject | null): GuiObject | null {
    const l = this.waktual!.idlist;
    let i = o ? l.indexOf(o) : -1;
    if (i < 0) return null;
    for (;;) {
      i = i === 0 ? l.length - 1 : i - 1;
      const p = l[i]!;
      if (p.enabled && p.callEvent) return p;
    }
  }

  callEvent(o: GuiObject, msg: GuiMsg): void {
    o.callEvent?.(msg, o);
  }

  private objectAt(ms: MsEvent): GuiObject | null {
    const w = this.waktual!;
    for (const o of w.objects) if (o.enabled && this.mouseInObject(ms, o, w) && o.callEvent) return o;
    return null;
  }

  doItEvents(msg: GuiMsg): void {
    const oz = this.tree.zavora();
    if (!this.desktop.length) {
      this.tree.terminate();
      return;
    }
    this.changeFlag = false;
    this.fCancelEvent = false;
    if (this.oAktual) this.oAktual.onEvent({ ...msg }, this.oAktual);
    if (msg.msg === E_MOUSE && msg.ms) {
      oz();
      const fwmsg: GuiMsg = { ...msg };
      const msev = msg.ms;
      this.aktivateWindow(msev);
      const anyButton = msev.tl1 || msev.tl2 || msev.tl3;
      if (!this.oAktual) {
        if (this.waktual!.objects.length && anyButton) {
          this.oAktual = this.objectAt(msev);
          if (this.oAktual) {
            this.callEvent(this.oAktual, { msg: E_GET_FOCUS });
            this.oAktual.onEnter();
            this.callEvent(this.oAktual, fwmsg);
          }
        }
      } else {
        const b = this.oAktual.enabled && this.mouseInObject(msev, this.oAktual, this.waktual!);
        if (b) this.callEvent(this.oAktual, fwmsg);
        if (anyButton && !b && this.oAktual) {
          this.oAktual.onExit();
          if (this.fCancelEvent) return;
          this.callEvent(this.oAktual, { msg: E_LOST_FOCUS });
          const p = this.objectAt(msev);
          if (p) this.oAktual = p;
          this.callEvent(this.oAktual, { msg: E_GET_FOCUS });
          this.oAktual.onEnter();
          if (p) this.callEvent(this.oAktual, fwmsg);
        }
      }
    }
    if (msg.msg === E_KEYBOARD) {
      oz();
      const code = msg.key ?? 0;
      if (this.oAktual) this.callEvent(this.oAktual, msg);
      if (code >> 8 === 0xf && this.waktual!.idlist.length) {
        if (!this.oAktual) this.oAktual = this.getLastId();
        if (this.oAktual) {
          this.fCancelEvent = false;
          this.oAktual.onExit();
          if (this.fCancelEvent) return;
          this.callEvent(this.oAktual, { msg: E_LOST_FOCUS });
        }
        this.oAktual = (code & 0xff) === 9 ? this.getNextId(this.oAktual) : this.getPrevId(this.oAktual);
        if (this.oAktual) {
          this.callEvent(this.oAktual, { msg: E_GET_FOCUS });
          this.oAktual.onEnter();
        }
      }
    }
    if (msg.msg === E_TIMER && this.oAktual) {
      this.callEvent(this.oAktual, msg);
      if (!this.cursorTick--) {
        msg.msg = E_CURSOR_TICK;
        this.callEvent(this.oAktual, msg);
        this.oAktual.onEvent(msg, this.oAktual);
        this.cursorTick = CURSOR_SPEED;
      }
    }
    if (msg.msg === E_CHANGE && this.oAktual) this.runBackground(this.oAktual.onChange);
    if (this.changeFlag) this.tree.send({ msg: E_CHANGE });
  }

  runBackground(p: () => void): void {
    const runner = (m: GuiMsg): void => {
      p();
      m.msg = -2;
    };
    this.tree.add(E_IDLE, runner);
  }

  onControlChange(proc: () => void): void {
    this.oEnd.onChange = proc;
  }

  onControlEnter(proc: () => void): void {
    this.oEnd.onEnter = proc;
  }

  onControlExit(proc: () => void): void {
    this.oEnd.onExit = proc;
  }

  onControlEvent(proc: GuiEventProc): void {
    this.oEnd.onEvent = proc;
  }

  terminateGui(): void {
    this.tree.terminate();
  }

  setChange(): void {
    this.changeFlag = true;
  }

  cancelEvent(): void {
    this.fCancelEvent = true;
  }

  setWindowModal(): void {
    if (this.waktual) this.waktual.modal = true;
  }

  findObject(w: GuiWindow, id: number): GuiObject | null {
    return w.objects.find((o) => o.id === id) ?? null;
  }

  private findObjectDesktop(winId: number, objId: number): { o: GuiObject; w: GuiWindow } | null {
    if (winId < 0) return null;
    const w = winId === 0 ? this.waktual : this.findWindow(winId);
    if (!w) return null;
    const o = this.findObject(w, objId);
    return o ? { o, w } : null;
  }

  private setObjectValue(redraw: boolean, o: GuiObject, value: string): void {
    const v = value.slice(0, Math.max(0, o.datasize - 1));
    if (o.data !== v) {
      o.data = v;
      if (redraw) this.redrawObject(o);
    }
  }

  private setObjectValueBin(redraw: boolean, o: GuiObject, value: number): void {
    const n = Math.min(o.datasize, 4);
    const v = n >= 4 ? value | 0 : value & ((1 << (8 * n)) - 1);
    if (o.data !== v) {
      o.data = v;
      if (redraw) this.redrawObject(o);
    }
  }

  setValue(winId: number, objId: number, value: string): void {
    const f = this.findObjectDesktop(winId, objId);
    if (f) this.setObjectValue(f.w === this.waktual, f.o, value);
  }

  setDefault(value: string): void {
    this.setObjectValue(false, this.oEnd, value);
  }

  cSetValue(winId: number, objId: number, cnst: number): void {
    const f = this.findObjectDesktop(winId, objId);
    if (f) this.setObjectValueBin(f.w === this.waktual, f.o, cnst);
  }

  cDefault(cnst: number): void {
    this.setObjectValueBin(false, this.oEnd, cnst);
  }

  fGetValue(winId: number, objId: number): number {
    const f = this.findObjectDesktop(winId, objId);
    if (!f) return 0;
    return typeof f.o.data === 'number' ? f.o.data : 0;
  }

  getValue(winId: number, objId: number): { data: number | string; datasize: number } | null {
    const f = this.findObjectDesktop(winId, objId);
    return f ? { data: f.o.data, datasize: f.o.datasize } : null;
  }

  gotoControl(objId: number): void {
    if (this.sendLost()) return;
    const x = this.waktual ? this.findObject(this.waktual, objId) : null;
    if (!x) return;
    this.oAktual = x;
    x.onEvent({ msg: E_GET_FOCUS }, x);
    this.callEvent(x, { msg: E_GET_FOCUS });
  }

  setEnable(winId: number, objId: number, condition: boolean): void {
    const f = this.findObjectDesktop(winId, objId);
    if (!f) return;
    if (f.o === this.oAktual) {
      if (this.sendLost()) return;
    } else this.oAktual = null;
    if (f.o.enabled !== condition) {
      f.o.enabled = condition;
      if (f.w === this.waktual) this.redrawObject(f.o);
    }
  }

  escape(tail: () => void): void {
    this.tree.escape(tail);
  }

  poll(): void {
    this.tree.poll({ msg: E_IDLE });
  }
}

export function applyBytes(name: string, v: { data: number | string; datasize: number }): string {
  if (typeof v.data === 'string') return v.data;
  let out = name;
  for (let i = 0; i < Math.min(v.datasize, 4); i++) {
    const ch = String.fromCharCode((v.data >>> (8 * i)) & 0xff);
    out = out.slice(0, i).padEnd(i, '\0') + ch + out.slice(i + 1);
  }
  const z = out.indexOf('\0');
  return z >= 0 ? out.slice(0, z) : out;
}
