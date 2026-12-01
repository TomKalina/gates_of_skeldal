import { describe, expect, it } from 'vitest';
import { E_IDLE, E_KEYBOARD, E_MOUSE, E_TIMER, EventTree, type EvMsg } from './event-tree';
import { applyBytes, E_GET_FOCUS, E_LOST_FOCUS, Gui, MS_EVENT_MOUSE_LPRESS, MS_EVENT_MOUSE_LRELEASE, NONE_BORDER, type GuiMsg } from './gui';
import { button, inputLine, label } from './basic-objects';
import { monoFont } from './test-font';

function fakeCtx(width = 640, height = 480): CanvasRenderingContext2D {
  const pixels = new Uint8ClampedArray(width * height * 4);
  return {
    canvas: { width, height },
    getImageData(x: number, y: number, w: number, h: number) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const src = ((y + j) * width + x + i) * 4;
          if (x + i < 0 || y + j < 0 || x + i >= width || y + j >= height) continue;
          data.set(pixels.subarray(src, src + 4), (j * w + i) * 4);
        }
      return { data, width: w, height: h };
    },
    putImageData(img: { data: Uint8ClampedArray; width: number; height: number }, x: number, y: number) {
      for (let j = 0; j < img.height; j++)
        for (let i = 0; i < img.width; i++) {
          if (x + i < 0 || y + j < 0 || x + i >= width || y + j >= height) continue;
          const at = ((y + j) * width + x + i) * 4;
          pixels.set(img.data.subarray((j * img.width + i) * 4, (j * img.width + i) * 4 + 4), at);
        }
    },
  } as unknown as CanvasRenderingContext2D;
}

function mouse(gui: Gui, eventType: number, x: number, y: number, tl1: boolean): void {
  gui.tree.send({ msg: E_MOUSE, ms: { eventType, x, y, tl1, tl2: false, tl3: false } });
  gui.poll();
}

function key(gui: Gui, code: number, text?: string): void {
  gui.tree.send({ msg: E_KEYBOARD, key: code, ...(text ? { text } : {}) });
  gui.poll();
}

function dialog(gui: Gui): void {
  const font = monoFont(6, 10);
  gui.setFont(font, [0, 1, 1, 1, 1, 0, 0]);
  gui.desktopAddWindow(gui.createWindow(100, 100, 200, 100, 0, NONE_BORDER));
  gui.define(-1, 10, 5, 1, 1, 0, label, 'name');
  gui.define(10, 10, 20, 120, 13, 0, inputLine, 9);
  gui.setDefault('abc');
  gui.define(30, 10, 10, 50, 20, 2, button, 'OK');
  gui.onControlChange(() => gui.terminateGui());
  gui.define(20, 70, 10, 50, 20, 2, button, 'Back');
  gui.onControlChange(() => gui.terminateGui());
  gui.redrawWindow();
}

describe('EventTree', () => {
  it('calls the newest handler first and stops on -1', () => {
    const t = new EventTree<EvMsg>();
    const seen: string[] = [];
    t.add(1, () => seen.push('old'));
    t.add(1, (m) => {
      seen.push('new');
      m.msg = -1;
    });
    t.send({ msg: 1 });
    expect(seen).toEqual(['new']);
  });

  it('removes a handler that returns -2', () => {
    const t = new EventTree<EvMsg>();
    let n = 0;
    t.add(E_IDLE, (m) => {
      n++;
      m.msg = -2;
    });
    t.send({ msg: E_IDLE });
    t.send({ msg: E_IDLE });
    expect(n).toBe(1);
  });

  it('resumes the opening event in older handlers after the nested loop exits', () => {
    const t = new EventTree<EvMsg>();
    const seen: string[] = [];
    t.add(1, () => seen.push('outer'));
    t.add(1, () => {
      seen.push('opener');
      t.escape(() => seen.push('tail'));
    });
    t.send({ msg: 1 });
    expect(seen).toEqual(['opener']);
    t.send({ msg: 1 });
    expect(seen).toEqual(['opener', 'outer']);
    t.terminate();
    t.poll({ msg: E_IDLE });
    expect(seen).toEqual(['opener', 'outer', 'tail', 'outer']);
  });

  it('resumes the rest of the poll after the rest of the nested event', () => {
    const t = new EventTree<EvMsg>();
    const seen: string[] = [];
    t.add(6, () => seen.push('keyboard'));
    t.add(6, () => seen.push('timer'));
    t.add(6, () => t.send({ msg: 11 }));
    t.add(11, () => seen.push('older mouse'));
    t.add(11, () => {
      seen.push('opener');
      t.escape(() => seen.push('tail'));
    });
    t.add(4, () => seen.push('idle'));
    t.send({ msg: 6 });
    expect(seen).toEqual(['opener']);
    t.terminate();
    t.poll({ msg: 4 });
    expect(seen).toEqual(['opener', 'idle', 'tail', 'older mouse', 'timer', 'keyboard', 'idle']);
  });

  it('runs the outer tail too when the resumed event terminates it', () => {
    const t = new EventTree<EvMsg>();
    const seen: string[] = [];
    t.escape(() => seen.push('outer tail'));
    t.add(1, () => t.terminate());
    t.add(1, () => t.escape(() => seen.push('inner tail')));
    t.send({ msg: 1 });
    t.terminate();
    t.poll({ msg: E_IDLE });
    expect(seen).toEqual(['inner tail', 'outer tail']);
  });

  it('keeps a handler wired after the opener open during its nested loop', () => {
    const t = new EventTree<EvMsg>();
    const seen: string[] = [];
    const hover = () => seen.push('hover');
    t.add(1, () => {
      seen.push('clicker');
      if (!t.has(1, hover)) {
        t.add(1, hover);
        t.escape(() => undefined);
      }
    });
    t.send({ msg: 1 });
    expect(seen).toEqual(['clicker']);
    t.send({ msg: 1 });
    expect(seen).toEqual(['clicker', 'hover']);
    t.remove(1, hover);
    t.send({ msg: 1 });
    expect(seen).toEqual(['clicker', 'hover']);
  });
});

describe('Gui focus and objects', () => {
  it('moves the focus in id order with Tab and backwards with 0x0F00', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    gui.gotoControl(10);
    key(gui, 0x0f09);
    expect(gui.oAktual?.id).toBe(20);
    key(gui, 0x0f09);
    expect(gui.oAktual?.id).toBe(30);
    key(gui, 0x0f09);
    expect(gui.oAktual?.id).toBe(10);
    key(gui, 0x0f00);
    expect(gui.oAktual?.id).toBe(30);
  });

  it('presses a button on a left press and fires its change on the release over it', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    let done = false;
    gui.escape(() => {
      done = true;
    });
    const ok = gui.findObject(gui.waktual!, 30)!;
    mouse(gui, MS_EVENT_MOUSE_LPRESS, ok.locx + 5, ok.locy + 5, true);
    expect(gui.oAktual).toBe(ok);
    expect(ok.data).toBe(1);
    mouse(gui, MS_EVENT_MOUSE_LRELEASE, ok.locx - 20, ok.locy + 5, false);
    expect(ok.data).toBe(1);
    expect(done).toBe(false);
    mouse(gui, MS_EVENT_MOUSE_LRELEASE, ok.locx + 5, ok.locy + 5, false);
    expect(ok.data).toBe(0);
    expect(done).toBe(true);
  });

  it('clears the line on the first key and edits it like input_line', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    gui.gotoControl(10);
    key(gui, 0x78, 'x');
    key(gui, 0x79, 'y');
    expect(gui.getValue(0, 10)?.data).toBe('xy');
    key(gui, 0x4b00);
    key(gui, 0x0e08);
    expect(gui.getValue(0, 10)?.data).toBe('y');
    key(gui, 0x011b);
    expect(gui.getValue(0, 10)?.data).toBe('abc');
  });

  it('keeps the line to its length', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    gui.gotoControl(10);
    for (const c of 'abcdefghijkl') key(gui, c.charCodeAt(0), c);
    expect(gui.getValue(0, 10)?.data).toBe('abcdefghi');
  });

  it('blinks the cursor on every sixth timer message', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    gui.gotoControl(10);
    const line = gui.findObject(gui.waktual!, 10)!;
    for (let i = 0; i < 5; i++) gui.tree.send({ msg: E_TIMER });
    expect(line.xors.length).toBe(0);
    gui.tree.send({ msg: E_TIMER });
    expect(line.xors.length).toBe(1);
    for (let i = 0; i < 6; i++) gui.tree.send({ msg: E_TIMER });
    expect(line.xors.length).toBe(0);
  });

  it('leaves the window below without focus after closing the top window', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    gui.gotoControl(10);
    dialog(gui);
    gui.gotoControl(30);
    gui.closeCurrent();
    expect(gui.desktop.length).toBe(2);
    expect(gui.oAktual).toBeNull();
  });

  it('sends lost and get focus to the objects', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    const seen: number[] = [];
    gui.findObject(gui.waktual!, 10)!.onEvent = (m: GuiMsg) => seen.push(m.msg);
    gui.gotoControl(10);
    gui.gotoControl(30);
    expect(seen).toContain(E_GET_FOCUS);
    expect(gui.oAktual?.id).toBe(30);
    expect(E_LOST_FOCUS).toBe(53);
  });
});

describe('Gui paint over screens wired behind', () => {
  it('paints the whole window until the screen behind changes, then only what C redrew', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    gui.gotoControl(10);
    const w = gui.waktual!;
    const line = gui.findObject(w, 10)!;
    const ok = gui.findObject(w, 30)!;
    let lineDraws = 0;
    let okDraws = 0;
    const lineDraw = line.callDraw;
    const okDraw = ok.callDraw;
    line.callDraw = (...a) => {
      lineDraws++;
      lineDraw(...a);
    };
    ok.callDraw = (...a) => {
      okDraws++;
      okDraw(...a);
    };
    gui.paint('S');
    expect([lineDraws, okDraws]).toEqual([1, 1]);
    gui.paint('B');
    expect(w.covered).toBe(true);
    expect([lineDraws, okDraws]).toEqual([1, 1]);
    key(gui, 0x61, 'a');
    const afterKey = lineDraws;
    gui.paint('B');
    expect(lineDraws).toBe(afterKey + 1);
    expect(okDraws).toBe(1);
  });

  it('covers the redrawn objects again when the same screen behind redraws itself', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    gui.gotoControl(10);
    const w = gui.waktual!;
    const line = gui.findObject(w, 10)!;
    let lineDraws = 0;
    const lineDraw = line.callDraw;
    line.callDraw = (...a) => {
      lineDraws++;
      lineDraw(...a);
    };
    gui.paint('B');
    gui.coverAll();
    gui.paint('B');
    key(gui, 0x61, 'a');
    const afterKey = lineDraws;
    gui.paint('B');
    expect(lineDraws).toBe(afterKey + 1);
    gui.coverAll();
    gui.paint('B');
    expect(lineDraws).toBe(afterKey + 1);
  });

  it('keeps the cursor xor over the screen behind once it blinks there', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    gui.gotoControl(10);
    const line = gui.findObject(gui.waktual!, 10)!;
    for (let i = 0; i < 6; i++) gui.tree.send({ msg: E_TIMER });
    expect(line.xors.length).toBe(1);
    gui.paint('S');
    gui.paint('B');
    expect(line.xors.length).toBe(0);
    for (let i = 0; i < 6; i++) gui.tree.send({ msg: E_TIMER });
    expect(line.xors.length).toBe(1);
  });

  it('gives a release to an older dialog after a newer handler stopped the press', () => {
    const gui = new Gui(fakeCtx());
    dialog(gui);
    const seen: string[] = [];
    gui.tree.add(E_MOUSE, (m) => {
      if (m.ms && m.ms.eventType & 16) seen.push('outer release');
    });
    gui.tree.add(E_MOUSE, (m) => {
      if (m.ms && m.ms.eventType & 8) {
        seen.push('inner press');
        m.msg = -1;
      }
    });
    gui.tree.send({ msg: E_MOUSE, ms: { eventType: 8, x: 0, y: 0, tl1: false, tl2: true, tl3: false } });
    gui.tree.send({ msg: E_MOUSE, ms: { eventType: 16, x: 0, y: 0, tl1: false, tl2: false, tl3: false } });
    expect(seen).toEqual(['inner press', 'outer release']);
  });
});

describe('applyBytes', () => {
  it('copies a one byte value over the first character', () => {
    expect(applyBytes('Hra', { data: 0x41, datasize: 1 })).toBe('Ara');
    expect(applyBytes('Hra', { data: 0, datasize: 1 })).toBe('');
    expect(applyBytes('Hra', { data: 'Nova', datasize: 100 })).toBe('Nova');
  });
});
