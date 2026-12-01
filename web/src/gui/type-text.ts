import { kamenickyToUnicode } from '../formats/enc-file';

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

export function typeTextKey(t: TypeText, znak: number, width: (s: string) => number, maxSize: number, maxChars: number): 'ok' | 'cancel' | null {
  const len = t.text.length;
  switch (znak & 0xff) {
    case 8:
      if (t.pos > 0) {
        t.pos--;
        t.text = t.text.slice(0, t.pos) + t.text.slice(t.pos + 1);
      }
      break;
    case 13:
      t.buffer = t.text;
      restart(t);
      return 'ok';
    case 27:
      restart(t);
      return 'cancel';
    case 0:
      switch (znak >> 8) {
        case 0x4b:
          if (t.pos > 0) t.pos--;
          break;
        case 0x4d:
          if (t.pos < len) t.pos++;
          break;
        case 0x47:
          t.pos = 0;
          break;
        case 0x4f:
          t.pos = len;
          break;
        case 0x53:
          if (len > t.pos) t.text = t.text.slice(0, t.pos) + t.text.slice(t.pos + 1);
          break;
        case 0x74:
          while (t.pos < len) {
            t.pos++;
            if (t.text[t.pos] === ' ') break;
          }
          break;
        case 0x73:
          while (t.pos > 0) {
            t.pos--;
            if (t.text[t.pos] === ' ') break;
          }
          break;
      }
      break;
    default: {
      const ch = kamenickyToUnicode(new Uint8Array([znak & 0xff]));
      if (t.edit) {
        if ((znak & 0xff) < 32 || width(t.text) + width(ch) > maxSize || len >= maxChars) break;
        t.text = t.text.slice(0, t.pos) + ch + t.text.slice(t.pos);
        t.pos++;
      } else {
        t.text = ch;
        t.pos = 1;
      }
    }
  }
  t.edit = true;
  return null;
}
