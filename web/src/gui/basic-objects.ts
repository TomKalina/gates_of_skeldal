import { drawAlignedText, drawBitmapText, textWidth } from '../gfx/bitmap-font';
import { E_CURSOR_TICK, E_GET_FOCUS, E_LOST_FOCUS, type Gui, type GuiMsg, type GuiObject, type GuiObjectClass } from './gui';
import { E_KEYBOARD, E_MOUSE } from './event-tree';
import { bar32, drawBorder, highlight, type Ctl3d } from './primitives';

export function defBorder(btype: number, color: number): Ctl3d {
  const hl = highlight(color);
  const ctl: Ctl3d = { light: hl.light, shadow: hl.shadow, bsize: 0, ctldef: 0 };
  switch (btype) {
    case 0: ctl.bsize = 0; break;
    case 1: ctl.light = color; ctl.shadow = color; ctl.bsize = 1; break;
    case 2: ctl.bsize = 2; ctl.ctldef = 0; break;
    case 3: ctl.bsize = 2; ctl.ctldef = 3; break;
    case 4: ctl.bsize = 1; ctl.ctldef = 0; break;
    case 5: ctl.bsize = 1; ctl.ctldef = 1; break;
    case 6: ctl.bsize = 2; ctl.ctldef = 1; break;
    case 7: ctl.bsize = 2; ctl.ctldef = 2; break;
  }
  return ctl;
}

function title(o: GuiObject): string {
  return typeof o.userptr === 'string' ? o.userptr : '';
}

export const label: GuiObjectClass = {
  init: (o, text) => {
    o.userptr = typeof text === 'string' ? text : '';
  },
  draw: (gui, x1, y1, _x2, _y2, o) => {
    if (o.font) drawBitmapText(gui.ctx, o.font, title(o), x1, y1, o.fColor);
  },
};

export const button: GuiObjectClass = {
  datasize: 1,
  init: (o, text) => {
    o.userptr = typeof text === 'string' ? text : '';
    o.data = 0;
  },
  draw: (gui, x1, y1, x2, y2, o) => {
    bar32(gui.ctx, x1, y1, x2, y2, o.color);
    const hl = highlight(o.color);
    const w = typeof o.data === 'number' ? o.data & 0xff : 0;
    drawBorder(gui.ctx, x1 + 2, y1 + 2, x2 - x1 - 4, y2 - y1 - 4, { ...hl, bsize: 2 - w, ctldef: (w << 1) + w });
    if (o.font) drawAlignedText(gui.ctx, o.font, title(o), ((x1 + x2) >> 1) + (w << 1), ((y1 + y2) >> 1) + (w << 1), 1, 1, o.fColor);
  },
  event: (msg, o) => {
    const gui = guiOf(o);
    if (msg.msg === E_MOUSE && msg.ms) {
      const ms = msg.ms;
      if (ms.eventType & 0x06) {
        if (ms.tl1) {
          o.data = 1;
          gui.redrawObject(o);
        } else if (o.data) {
          o.data = 0;
          gui.redrawObject(o);
          gui.setChange();
        }
      }
    }
    if (msg.msg === E_GET_FOCUS || msg.msg === E_LOST_FOCUS) {
      o.data = 0;
      gui.redrawObject(o);
    }
  },
};

export function guiOf(o: GuiObject): Gui {
  return o.gui;
}

interface InputLineState {
  len: number;
  start: number;
}

function inputState(o: GuiObject): InputLineState {
  return o.userptr as InputLineState;
}

function charSize(o: GuiObject, ch: string | undefined): number {
  return o.font && ch !== undefined ? textWidth(o.font, ch) & 0xff : 0;
}

export const inputLine: GuiObjectClass = {
  init: (o, len) => {
    const st: InputLineState = { len: Number(len), start: 0 };
    o.userptr = st;
    o.datasize = st.len + 1;
    o.data = '';
  },
  draw: (gui, x1, y1, x2, y2, o) => {
    bar32(gui.ctx, x1, y1, x2, y2, o.color);
    const chars = [...String(o.data)];
    if (!chars.length || !o.font) return;
    let shift = inputState(o).start;
    if (shift >= chars.length) shift = 0;
    let i = shift;
    let d = chars[i++]!;
    let x = x1 + textWidth(o.font, d);
    let pos = x1;
    while (x < x2) {
      pos += drawBitmapText(gui.ctx, o.font, d, pos, y1, o.fColor);
      if (i >= chars.length) break;
      d = chars[i++]!;
      x = pos + textWidth(o.font, d);
    }
  },
  event: inputLineEvent,
};

function inputLineEvent(msg: GuiMsg, o: GuiObject): void {
  const gui = guiOf(o);
  const st = inputState(o);
  const len = st.len;
  let chars = [...String(o.data)];
  switch (msg.msg) {
    case E_GET_FOCUS:
      gui.inputCursor = 0;
      gui.inputSave = String(o.data);
      gui.inputClear = true;
      break;
    case E_LOST_FOCUS:
      gui.inputCursor = 0;
      st.start = 0;
      gui.redrawObject(o);
      break;
    case E_CURSOR_TICK: {
      let xpos = 0;
      let j = -1;
      do {
        xpos = 0;
        j++;
        for (let i = st.start; i < gui.inputCursor; i++) {
          const d = charSize(o, chars[i]);
          xpos += d === 0 ? 1 : d;
        }
        if (xpos >= o.xs) st.start++;
        if (xpos === 0) st.start--;
        if (st.start < 0) st.start = 0;
      } while ((xpos === 0 || xpos >= o.xs) && gui.inputCursor);
      if (j) gui.redrawObject(o);
      gui.xorRectangle(o, o.locx + xpos, o.locy, 1, o.ys);
      break;
    }
    case E_MOUSE: {
      const ms = msg.ms;
      if (!ms) break;
      const msx = ms.x - o.locx;
      if (ms.eventType & 2) {
        let xpos = 0;
        for (gui.inputCursor = st.start; gui.inputCursor < chars.length; gui.inputCursor++) {
          xpos += charSize(o, chars[gui.inputCursor]);
          if (xpos > msx) break;
        }
        gui.redrawObject(o);
      }
      break;
    }
    case E_KEYBOARD: {
      const code = msg.key ?? 0;
      gui.cancelEvent();
      const key = code & 0xff;
      let slen = chars.length;
      if (!key) {
        switch (code >> 8) {
          case 0x4d: if (gui.inputCursor < slen) gui.inputCursor++; break;
          case 0x4b: if (gui.inputCursor > 0) gui.inputCursor--; break;
          case 0x53: if (gui.inputCursor < slen) { chars.splice(gui.inputCursor, 1); slen--; } break;
          case 0x47: gui.inputCursor = 0; break;
          case 0x4f: gui.inputCursor = slen; break;
        }
      } else {
        switch (key) {
          case 8:
            if (gui.inputCursor > 0) {
              chars.splice(gui.inputCursor - 1, 1);
              slen--;
              gui.inputCursor--;
            }
            break;
          case 13:
            break;
          case 27:
            chars = [...gui.inputSave];
            slen = chars.length;
            if (gui.inputCursor > slen) gui.inputCursor = slen;
            break;
          default:
            if (key >= 32 && (slen < len || gui.inputClear)) {
              if (gui.inputClear) {
                chars = [];
                gui.inputCursor = 0;
                slen = 0;
              }
              chars.splice(gui.inputCursor++, 0, msg.text ?? String.fromCharCode(key));
            }
        }
      }
      o.data = chars.join('');
      if (!gui.inputCursor) st.start = 0;
      gui.redrawObject(o);
      msg.msg = E_CURSOR_TICK;
      inputLineEvent(msg, o);
      gui.inputClear = false;
      msg.msg = -1;
      break;
    }
  }
}
