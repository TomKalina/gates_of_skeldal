import { describe, expect, it } from 'vitest';
import { fingerCursor, H_MS_DEFAULT, H_MS_WHO, H_MS_ZARE, itemCursor, mouseCursorState, mouseSetCursor, mouseSetDefault, registerCursor } from './mouse-cursor';

describe('mouse_set_cursor', () => {
  const arrow = {} as CanvasImageSource;
  const who = {} as CanvasImageSource;
  registerCursor(H_MS_DEFAULT, arrow);
  registerCursor(H_MS_WHO, who);

  it('shows registered pictures with the finger at their corner', () => {
    mouseSetDefault(H_MS_WHO);
    expect(mouseCursorState().current).toEqual({ image: who, hotX: 0, hotY: 0 });
    mouseSetCursor(H_MS_DEFAULT);
    expect(mouseCursorState().current?.image).toBe(arrow);
  });

  it('puts the finger of an item cursor at the icon centre like 45/2,55/2', () => {
    const c = itemCursor(arrow);
    expect([c.hotX, c.hotY]).toEqual([22, 27]);
    mouseSetCursor(c);
    expect(mouseCursorState().current).toBe(c);
  });

  it('moves the finger like set_ms_finger and ignores unregistered pictures', () => {
    expect(fingerCursor(H_MS_ZARE, 5, 5)).toBeNull();
    expect(fingerCursor(H_MS_WHO, 5, 5)).toEqual({ image: who, hotX: 5, hotY: 5 });
  });
});
