export interface TypeText {
  buffer: string;
  text: string;
  pos: number;
  edit: boolean;
}

export function typeTextStart(buffer: string): TypeText {
  return { buffer, text: buffer, pos: buffer.length, edit: false };
}

function restart(t: TypeText): void {
  t.text = t.buffer;
  t.pos = t.text.length;
  t.edit = false;
}

export function typeTextKey(t: TypeText, key: string, ctrl: boolean, width: (s: string) => number, maxSize: number, maxChars: number): 'ok' | 'cancel' | null {
  const len = t.text.length;
  switch (key) {
    case 'Backspace':
      if (t.pos > 0) {
        t.pos--;
        t.text = t.text.slice(0, t.pos) + t.text.slice(t.pos + 1);
      }
      break;
    case 'Enter':
      t.buffer = t.text;
      restart(t);
      return 'ok';
    case 'Escape':
      restart(t);
      return 'cancel';
    case 'ArrowLeft':
      if (ctrl) {
        while (t.pos > 0) {
          t.pos--;
          if (t.text[t.pos] === ' ') break;
        }
      } else if (t.pos > 0) t.pos--;
      break;
    case 'ArrowRight':
      if (ctrl) {
        while (t.pos < len) {
          t.pos++;
          if (t.text[t.pos] === ' ') break;
        }
      } else if (t.pos < len) t.pos++;
      break;
    case 'Home':
      t.pos = 0;
      break;
    case 'End':
      t.pos = len;
      break;
    case 'Delete':
      if (len > t.pos) t.text = t.text.slice(0, t.pos) + t.text.slice(t.pos + 1);
      break;
    default: {
      const ch = key === 'Tab' ? '\t' : key.length === 1 ? key : '';
      if (ch) {
        if (t.edit) {
          if (ch < ' ' || width(t.text) + width(ch) > maxSize || len >= maxChars) break;
          t.text = t.text.slice(0, t.pos) + ch + t.text.slice(t.pos);
          t.pos++;
        } else {
          t.text = ch;
          t.pos = 1;
        }
      }
    }
  }
  t.edit = true;
  return null;
}
