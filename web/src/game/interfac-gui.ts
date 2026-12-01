import { drawAlignedText, fontColors, rgb555, textHeight, textWidth, type BitmapFont, type FontColors } from '../gfx/bitmap-font';
import { button, defBorder, inputLine, label } from '../gui/basic-objects';
import { E_KEYBOARD, E_MOUSE } from '../gui/event-tree';
import { E_LOST_FOCUS, flatColor, MS_EVENT_MOUSE_RPRESS, type Gui, type GuiMsg, type GuiEventProc, type GuiObject, type GuiObjectClass, type GuiWindow } from '../gui/gui';
import { BAR_COLOR, MES_MAXSIZE } from '../gui/message-box';
import { putIndexed, texturedBar, transBar32, zalamovani, type Ctl3d, type IndexedImage } from '../gui/primitives';

export const H_WINTXTR = 45;
export const CHECK_BOX_ANIM = 6;
const WHITE = rgb555(31, 31, 31);
export const MSG_COLOR1 = rgb555(30, 30, 23);
export const MSG_COLOR_T: FontColors = [0x8000, rgb555(24, 31, 24), rgb555(24, 31, 24), rgb555(24, 31, 24), rgb555(24, 31, 24), 0, 0];

export function showTexturedButton(ctx: CanvasRenderingContext2D, x: number, y: number, xs: number, ys: number, tex: IndexedImage | undefined, border3d: Ctl3d): void {
  if (tex) texturedBar(ctx, tex, x, y, xs, ys, border3d.light, border3d.shadow);
  for (let i = border3d.bsize - 1; i >= 0; i--) {
    const a = border3d.ctldef & (1 << i) ? 0 : WHITE;
    const b = border3d.ctldef & (1 << i) ? WHITE : 0;
    transBar32(ctx, x + i, y + i, xs - (i << 1), 1, a);
    transBar32(ctx, x + i, y + ys - i - 1, xs - (i << 1), 1, b);
    transBar32(ctx, x + i, y + i, 1, ys - (i << 1), a);
    transBar32(ctx, x + xs - i - 1, y + i, 1, ys - (i << 1), b);
  }
}

export function addWindow(gui: Gui, x: number, y: number, xs: number, ys: number, texture: number, tex: IndexedImage | undefined, border: number, txtx: number, txty: number): GuiWindow {
  xs &= ~1;
  const wb: Ctl3d = { bsize: Math.abs(border), ctldef: border < 0 ? 0xffff : 0, light: txtx, shadow: txty };
  const w = gui.createWindow(x, y, xs, ys, texture, wb);
  w.drawEvent = (g, win) => {
    showTexturedButton(g.ctx, win.x, win.y, win.xs - 10, win.ys - 10, tex, win.border3d);
    transBar32(g.ctx, win.x + 10, win.y + win.ys - 10, win.xs - 10, 10, 0);
    transBar32(g.ctx, win.x + win.xs - 10, win.y + 10, 10, win.ys - 20, 0);
  };
  gui.desktopAddWindow(w);
  return w;
}

export function openMessageWin(gui: Gui, font: BitmapFont, tex: IndexedImage | undefined, texts: readonly string[]): GuiWindow {
  gui.setFont(font, MSG_COLOR_T);
  const wrapped = zalamovani(font, texts[0] ?? '', MES_MAXSIZE);
  let maxxs = wrapped.xs;
  let maxys = wrapped.ys;
  let maxws = 0;
  let wsys = 0;
  for (let i = 1; i < texts.length; i++) {
    maxws = Math.max(maxws, textWidth(font, texts[i]!));
    wsys = Math.max(wsys, textHeight(font, texts[i]!));
  }
  maxws += 10;
  if (maxws < 50) maxws = 50;
  const wscelk = (texts.length - 1) * (maxws + 20);
  if (wscelk > maxxs) maxxs = wscelk;
  const wsy = 10 + wsys;
  maxys += wsy + 40;
  if (maxys < 50) maxys = 50;
  maxxs += 20;
  const w = addWindow(gui, 320 - (maxxs >> 1), 180 - (maxys >> 1), maxxs + 10, maxys + 10, H_WINTXTR, tex, 2, 0, 0);
  gui.setWindowModal();
  let y = 10;
  for (const text of wrapped.lines) {
    if (!text) break;
    gui.define(-1, 10, y, 1, 1, 0, label, text);
    y += textHeight(font, text);
  }
  let wsx = (maxxs - wscelk) >> 1;
  for (let i = 1; i < texts.length; i++) {
    gui.define(i - 1, wsx + 10, wsy, maxws + 10, wsys + 10, 3, button, texts[i]);
    gui.property(defBorder(5, BAR_COLOR), font, flatColor(MSG_COLOR1), BAR_COLOR);
    gui.onControlChange(() => gui.terminateGui());
    wsx += maxws + 20;
  }
  gui.redrawWindow();
  return w;
}

export function message(gui: Gui, font: BitmapFont, tex: IndexedImage | undefined, texts: readonly string[], keys: string, def: number, canc: number, done: (id: number) => void): GuiWindow {
  const upperKeys = keys.toUpperCase();
  const messageKeyboard = (m: GuiMsg): void => {
    if (m.msg !== E_KEYBOARD) return;
    const code = (m.key ?? 0) & 0xff;
    if (code === 0) return;
    const ch = String.fromCharCode(code).toUpperCase();
    const key = code === 13 ? def : code === 27 ? canc : upperKeys.indexOf(ch);
    if (key !== -1) {
      gui.gotoControl(key);
      gui.terminateGui();
    }
  };
  const messageMouse = (m: GuiMsg): void => {
    if (m.msg === E_MOUSE && m.ms && m.ms.eventType & MS_EVENT_MOUSE_RPRESS) {
      gui.gotoControl(canc);
      gui.terminateGui();
      m.msg = -1;
    }
  };
  const win = openMessageWin(gui, font, tex, texts);
  gui.tree.add(E_KEYBOARD, messageKeyboard);
  gui.tree.add(E_MOUSE, messageMouse);
  gui.escape(() => {
    const id = gui.oAktual ? gui.oAktual.id : 0;
    gui.tree.remove(E_KEYBOARD, messageKeyboard);
    gui.tree.remove(E_MOUSE, messageMouse);
    gui.closeCurrent();
    done(id);
  });
  return win;
}

export function smlouvatWindow(gui: Gui, font: BitmapFont, tex: IndexedImage | undefined, texty: (n: number) => string, cena: number, inputEvent: GuiEventProc, joystick = false): GuiWindow {
  const j = joystick ? 1 : 0;
  gui.setFont(font, fontColors(WHITE));
  const w = addWindow(gui, 170, 130, 300, 100 + j * 135, H_WINTXTR, tex, 3, 20, 20);
  gui.define(-1, 10, 15, 1, 1, 0, label, texty(241));
  gui.define(-1, 150, 15, 100, 13, 0, label, String(cena));
  gui.setFont(font, fontColors(MSG_COLOR1));
  gui.define(-1, 10, 30, 1, 1, 0, label, texty(238));
  gui.define(10, 150, 30, 100, 13, 0, inputLine, 7, 0, 0, '');
  gui.property(defBorder(5, BAR_COLOR), null, null, 0);
  gui.setDefault('');
  gui.onControlEvent(inputEvent);
  gui.define(20, 20, 20, 80, 20, 2, button, texty(239));
  gui.property(defBorder(5, BAR_COLOR), null, null, BAR_COLOR);
  gui.onControlChange(() => gui.terminateGui());
  gui.define(30, 110, 20, 80, 20, 2, button, texty(230));
  gui.property(defBorder(5, BAR_COLOR), null, null, BAR_COLOR);
  gui.onControlChange(() => gui.terminateGui());
  if (j) {
    for (let i = 0; i < 9; ++i) {
      const gx = (2 - (i % 3)) * 35;
      const gy = Math.trunc(i / 3) * 35;
      gui.define(41 + i, 50 + gx, 85 + gy, 30, 30, 2, button, String.fromCharCode(i + 49));
      gui.property(defBorder(0, BAR_COLOR), null, null, BAR_COLOR);
      gui.onControlChange(() => addNumber(gui));
    }
    gui.define(40, 85, 50, 30, 30, 2, button, '0');
    gui.property(defBorder(0, BAR_COLOR), null, null, BAR_COLOR);
    gui.onControlChange(() => addNumber(gui));
    gui.define(50, 50, 50, 30, 30, 2, button, '<-');
    gui.property(defBorder(0, BAR_COLOR), null, null, BAR_COLOR);
    gui.onControlChange(() => removeNumber(gui));
  }
  gui.redrawWindow();
  gui.setFont(font, fontColors(WHITE));
  return w;
}

function addNumberCb(gui: Gui, key: number): void {
  if (gui.oAktual) gui.callEvent(gui.oAktual, { msg: E_KEYBOARD, key });
}

function addNumber(gui: Gui): void {
  if (!gui.oAktual) return;
  const n = gui.oAktual.id - 40;
  gui.gotoControl(10);
  addNumberCb(gui, 0x4f00);
  addNumberCb(gui, n + 48);
}

function removeNumber(gui: Gui): void {
  if (!gui.oAktual) return;
  gui.gotoControl(10);
  addNumberCb(gui, 0x4f00);
  addNumberCb(gui, 8);
}

export function askSaveWindow(gui: Gui, font: BitmapFont, tex: IndexedImage | undefined, texty: (n: number) => string, name: string, nameSize: number, allowRemove: boolean): GuiWindow {
  gui.setFont(font, fontColors(WHITE));
  const w = addWindow(gui, 170, 130, 300, 100, H_WINTXTR, tex, 3, 20, 20);
  gui.define(-1, 10, 15, 1, 1, 0, label, texty(98));
  gui.define(10, 10, 30, 270, 13, 0, inputLine, nameSize - 1);
  gui.property(defBorder(5, BAR_COLOR), null, null, 0);
  gui.setDefault(name);
  gui.define(20, 20, 20, 60, 20, 2, button, texty(239));
  gui.property(defBorder(5, BAR_COLOR), null, null, BAR_COLOR);
  gui.onControlChange(() => gui.terminateGui());
  gui.define(30, 90, 20, 60, 20, 2, button, texty(80));
  gui.property(defBorder(5, BAR_COLOR), null, null, BAR_COLOR);
  gui.onControlChange(() => gui.terminateGui());
  if (allowRemove) {
    gui.define(40, 10, 20, 70, 20, 3, button, texty(172));
    gui.property(defBorder(5, BAR_COLOR), null, null, BAR_COLOR);
    gui.onControlChange(() => gui.terminateGui());
  }
  gui.redrawWindow();
  return w;
}

function savedBackground(gui: Gui, o: GuiObject, x: number, y: number, xs: number, ys: number): ImageData | null {
  const bg = o.userptr as { bg?: ImageData | null } | null;
  if (bg && bg.bg) {
    gui.ctx.putImageData(bg.bg, x, y);
    return bg.bg;
  }
  const img = gui.ctx.getImageData(x, y, xs, ys);
  if (bg) bg.bg = img;
  else o.userptr = { bg: img };
  return null;
}

export function skeldalCheckbox(pic: IndexedImage): GuiObjectClass {
  return {
    datasize: 1,
    draw: (gui, x1, y1, _x2, _y2, o) => {
      const w = pic.width;
      savedBackground(gui, o, x1, y1, w, w);
      const phase = (CHECK_BOX_ANIM - ((Number(o.data) & 0xff) >> 1)) * 20;
      putIndexed(gui.ctx, pic, x1, y1, phase, w, w);
    },
    event: (msg, o) => {
      if (msg.msg === E_MOUSE && msg.ms && msg.ms.eventType & 0x2) {
        o.data = (Number(o.data) ^ 1) & 0xff;
        o.gui.setChange();
      }
    },
  };
}

export function animateCheckbox(gui: Gui, firstId: number, lastId: number, step: number): void {
  for (let i = firstId; i <= lastId; i += step) {
    let c = gui.fGetValue(0, i) & 0xff;
    const pos = c >> 1;
    if (c & 1 && pos < CHECK_BOX_ANIM) {
      c += 2;
      gui.cSetValue(0, i, c);
    } else if (~c & 1 && pos > 0) {
      c -= 2;
      gui.cSetValue(0, i, c);
    }
  }
}

export function setupOkButton(pic: IndexedImage): GuiObjectClass {
  return {
    datasize: 1,
    init: (o, title) => {
      o.userptr = { title: typeof title === 'string' ? title : '', bg: null };
      o.data = 0;
    },
    draw: (gui, x1, y1, x2, y2, o) => {
      const z = o.userptr as { title: string; bg: ImageData | null };
      const first = !z.bg;
      if (first) z.bg = gui.ctx.getImageData(x1, y1, pic.width, pic.height);
      if (o.data) putIndexed(gui.ctx, pic, x1, y1);
      else if (!first) gui.ctx.putImageData(z.bg!, x1, y1);
      if (o.font) drawAlignedText(gui.ctx, o.font, z.title, (x1 + 10 + x2) >> 1, (y1 + y2) >> 1, 1, 1, o.fColor);
    },
    event: (msg, o) => {
      if (msg.msg === E_MOUSE && msg.ms) {
        if (msg.ms.eventType & 0x2) {
          o.data = 1;
          o.gui.redrawObject(o);
        } else if (msg.ms.eventType & 0x4) {
          o.data = 0;
          o.gui.redrawObject(o);
          o.gui.setChange();
        }
      } else if (msg.msg === E_LOST_FOCUS) {
        o.data = 0;
        o.gui.redrawObject(o);
      }
    },
  };
}

export function skeldalSoupak(pic: IndexedImage): GuiObjectClass {
  return {
    datasize: 4,
    init: (o, range) => {
      o.userptr = { range: Number(range), bg: null };
    },
    draw: (gui, x1, y1, x2, y2, o) => {
      const z = o.userptr as { range: number; bg: ImageData | null };
      const total = y2 - y1 - pic.height;
      const xpos = y2 - pic.height - Math.trunc((Number(o.data) * total) / z.range);
      savedBackground(gui, o, x1, y1, x2 - x1 + 1, y2 - y1 + 1);
      putIndexed(gui.ctx, pic, x1, xpos);
    },
    event: (msg, o) => {
      const ms = msg.ms;
      if (msg.msg !== E_MOUSE || !ms || !ms.tl1) return;
      const z = o.userptr as { range: number };
      const total = o.ys - pic.height;
      const ypos = ms.y - o.locy + (pic.height >> 1);
      let v = Math.trunc(((o.ys - ypos) * z.range) / total);
      if (v < 0) v = 0;
      if (v > z.range) v = z.range;
      o.data = v;
      o.gui.redrawObject(o);
      o.gui.setChange();
    },
  };
}
