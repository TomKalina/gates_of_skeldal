import { describe, expect, it } from 'vitest';
import { E_KEYBOARD, E_MOUSE } from '../gui/event-tree';
import { Gui, MS_EVENT_MOUSE_LPRESS, MS_EVENT_MOUSE_LRELEASE, MS_EVENT_MOUSE_RPRESS } from '../gui/gui';
import { monoFont } from '../gui/test-font';
import { message, smlouvatWindow } from './interfac-gui';

function fakeCtx(width = 640, height = 480): CanvasRenderingContext2D {
  const pixels = new Uint8ClampedArray(width * height * 4);
  return {
    canvas: { width, height },
    getImageData(x: number, y: number, w: number, h: number) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          if (x + i < 0 || y + j < 0 || x + i >= width || y + j >= height) continue;
          const src = ((y + j) * width + x + i) * 4;
          data.set(pixels.subarray(src, src + 4), (j * w + i) * 4);
        }
      return { data, width: w, height: h };
    },
    putImageData(img: { data: Uint8ClampedArray; width: number; height: number }, x: number, y: number) {
      for (let j = 0; j < img.height; j++)
        for (let i = 0; i < img.width; i++) {
          if (x + i < 0 || y + j < 0 || x + i >= width || y + j >= height) continue;
          pixels.set(img.data.subarray((j * img.width + i) * 4, (j * img.width + i) * 4 + 4), ((y + j) * width + x + i) * 4);
        }
    },
  } as unknown as CanvasRenderingContext2D;
}

function mouse(gui: Gui, eventType: number, x: number, y: number, tl1: boolean): void {
  gui.tree.send({ msg: E_MOUSE, ms: { eventType, x, y, tl1, tl2: false, tl3: false } });
  gui.poll();
}

function key(gui: Gui, code: number): void {
  gui.tree.send({ msg: E_KEYBOARD, key: code });
  gui.poll();
}

function open(gui: Gui, done: (id: number) => void): void {
  message(gui, monoFont(6, 10), undefined, ['Opravdu?', 'Ano', 'Ne'], 'AN', 0, 1, done);
}

describe('message', () => {
  it('returns the button of a hot key and closes the window', () => {
    const gui = new Gui(fakeCtx());
    const got: number[] = [];
    open(gui, (id) => got.push(id));
    expect(gui.desktop).toHaveLength(2);
    key(gui, 'n'.charCodeAt(0));
    expect(got).toEqual([1]);
    expect(gui.desktop).toHaveLength(1);
  });

  it('maps Enter to the default and Esc to the cancel button', () => {
    const gui = new Gui(fakeCtx());
    const got: number[] = [];
    open(gui, (id) => got.push(id));
    key(gui, 0x1c0d);
    open(gui, (id) => got.push(id));
    key(gui, 0x011b);
    expect(got).toEqual([0, 1]);
  });

  it('cancels on a right press and returns the clicked button', () => {
    const gui = new Gui(fakeCtx());
    const got: number[] = [];
    open(gui, (id) => got.push(id));
    mouse(gui, MS_EVENT_MOUSE_RPRESS, 0, 0, false);
    open(gui, (id) => got.push(id));
    const b = gui.findObject(gui.waktual!, 0)!;
    mouse(gui, MS_EVENT_MOUSE_LPRESS, b.locx + 2, b.locy + 2, true);
    expect(got).toEqual([1]);
    mouse(gui, MS_EVENT_MOUSE_LRELEASE, b.locx + 2, b.locy + 2, false);
    expect(got).toEqual([1, 0]);
  });

  it('ignores keys that are not listed', () => {
    const gui = new Gui(fakeCtx());
    const got: number[] = [];
    open(gui, (id) => got.push(id));
    key(gui, 'x'.charCodeAt(0));
    key(gui, 0x4800);
    expect(got).toEqual([]);
  });
});

describe('smlouvatWindow', () => {
  function click(gui: Gui, id: number): void {
    const b = gui.findObject(gui.waktual!, id)!;
    mouse(gui, MS_EVENT_MOUSE_LPRESS, b.locx + 2, b.locy + 2, true);
    mouse(gui, MS_EVENT_MOUSE_LRELEASE, b.locx + 2, b.locy + 2, false);
  }

  function open(joystick: boolean): Gui {
    const gui = new Gui(fakeCtx());
    smlouvatWindow(gui, monoFont(6, 10), undefined, (n) => `t${n}`, 100, () => undefined, joystick);
    gui.gotoControl(10);
    return gui;
  }

  it('has no number pad without a joystick', () => {
    const gui = open(false);
    expect(gui.waktual!.ys).toBe(100);
    expect(gui.findObject(gui.waktual!, 40)).toBeNull();
  });

  it('lays out the joystick number pad like C', () => {
    const gui = open(true);
    const w = gui.waktual!;
    expect(w.ys).toBe(235);
    const at = (id: number) => {
      const o = gui.findObject(w, id)!;
      return [o.locx, o.locy, o.xs, o.ys];
    };
    expect(at(41)).toEqual([w.x + w.xs - 150, w.y + w.ys - 115, 30, 30]);
    expect(at(43)).toEqual([w.x + w.xs - 80, w.y + w.ys - 115, 30, 30]);
    expect(at(49)).toEqual([w.x + w.xs - 80, w.y + w.ys - 185, 30, 30]);
    expect(at(40)).toEqual([w.x + w.xs - 115, w.y + w.ys - 80, 30, 30]);
    expect(at(50)).toEqual([w.x + w.xs - 80, w.y + w.ys - 80, 30, 30]);
  });

  it('appends digits at the end and removes the last one', () => {
    const gui = open(true);
    click(gui, 41);
    click(gui, 49);
    click(gui, 40);
    expect(gui.getValue(0, 10)?.data).toBe('190');
    expect(gui.oAktual?.id).toBe(10);
    gui.inputCursor = 0;
    click(gui, 50);
    expect(gui.getValue(0, 10)?.data).toBe('19');
  });
});
