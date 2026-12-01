export function dumpFileName(counter: number): string {
  return `dump${String(counter).padStart(4, '0')}.bmp`;
}

export function saveDumpBmp(rgba: ArrayLike<number>, width: number, height: number): Uint8Array<ArrayBuffer> {
  const size = width * height * 3;
  const out = new Uint8Array(0x36 + size);
  const v = new DataView(out.buffer);
  out[0] = 0x42;
  out[1] = 0x4d;
  v.setInt32(2, size + 0x36, true);
  v.setInt32(6, 0, true);
  v.setInt32(10, 0x36, true);
  v.setInt32(14, 0x28, true);
  v.setInt32(18, width, true);
  v.setInt32(22, height, true);
  v.setInt16(26, 1, true);
  v.setInt16(28, 24, true);
  v.setInt32(30, 0, true);
  v.setInt32(34, size, true);
  let o = 0x36;
  for (let y = height; y > 0; y--) {
    for (let x = 0; x < width; x++) {
      const p = ((y - 1) * width + x) * 4;
      const i = (((rgba[p] ?? 0) >> 3) << 10) | (((rgba[p + 1] ?? 0) >> 3) << 5) | ((rgba[p + 2] ?? 0) >> 3);
      const b = (i & 0x1f) << 3;
      const g = (i & 0x7ff) >> 3;
      const r = i >> 8;
      const c = (r * 256 + g) * 256 + b;
      out[o++] = c & 0xff;
      out[o++] = (c >> 8) & 0xff;
      out[o++] = (c >> 16) & 0xff;
    }
  }
  return out;
}

let dumpCounter = -1;

export function saveDump(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const bmp = saveDumpBmp(image.data, canvas.width, canvas.height);
  const url = URL.createObjectURL(new Blob([bmp], { type: 'image/bmp' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = dumpFileName(++dumpCounter);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function globalKbd(key: number, canvas: HTMLCanvasElement): void {
  if (key >> 8 === 0x3b) saveDump(canvas);
}
