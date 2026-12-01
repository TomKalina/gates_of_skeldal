import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const WEB_DIR = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(WEB_DIR, '.snapshots');
const DATA_DIR = process.env.SKELDAL_DATA ?? path.resolve(WEB_DIR, '..', 'data');
const NATIVE_BIN = process.env.SKELDAL_NATIVE_BIN;
const NATIVE_INI = process.env.SKELDAL_NATIVE_INI;
const CHROME = process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DEV_URL = process.env.SKELDAL_DEV_URL ?? 'http://localhost:5173/';
const WIDTH = 640;
const HEIGHT = 480;
const VIEWPORT = { y: 17, height: 360 };
const TOLERANCE = 24;

const DEFAULT_POSITIONS = [
  'start:LESPRED.MAP',
  'hut:LESPRED.MAP:27:3',
  'library:LESPRED.MAP:18:0',
  'window:LESPRED.MAP:18:2',
  'corridor:LESPRED.MAP:13:1',
  'forest:LESPRED.MAP:82:0',
  'automap:LESPRED.MAP:18:3:map',
  'skret:SKRETI.MAP:3:3',
  'pillar:SKRETI.MAP:36:3',
  'stryga:SKRETI.MAP:287:2',
  'mobside:SKRETI.MAP:290:3',
  'runes:LESPRED.MAP:18:0:runes',
  'text:LESPRED.MAP:18:0:text',
  'quit:LESPRED.MAP:18:0:quit',
  'setup:LESPRED.MAP:18:0:setup',
  'sleep:LESPRED.MAP:18:0:sleep',
  'book:LESPRED.MAP:18:0:book',
  'book2:LESPRED.MAP:18:0:book2',
  'notes:LESPRED.MAP:18:0:notes',
  'globbtn:LESPRED.MAP:18:0:globbtn',
  'globmap:LESPRED.MAP:18:0:globmap',
  'minimap:LESPRED.MAP:82:1:minimap',
  'dialog:CAREDBAR.MAP:127:2:dialog',
  'shop:CAREDBAR.MAP:127:2:shop',
  'split:LESPRED.MAP:82:0:split',
  'splitc:LESPRED.MAP:13:3:split',
  'stoned:SKRETI.MAP:3:3:stoned',
  'boat:LESDRIAD.MAP:221:2',
  'boatfar:LESDRIAD.MAP:220:2',
  'truesee:LESZA.MAP:25:2:truesee',
  'trueseev:SKRETI.MAP:13:1:truesee',
  'blind:LESPRED.MAP:18:0:blind',
  'inv:LESPRED.MAP:18:0:inv',
  'invstoned:LESPRED.MAP:18:0:invstoned',
  'invinvis:LESPRED.MAP:18:0:invinvis',
  'dead:LESPRED.MAP:18:0:dead',
  'save:LESPRED.MAP:18:0:save',
  'load:LESPRED.MAP:18:0:load',
  'haggle:CAREDBAR.MAP:127:2:haggle',
  'asksave:LESPRED.MAP:18:0:asksave',
  'asksavec:LESPRED.MAP:18:0:asksavec',
  'menu:MENU:0',
  'menulogo:MENU:17',
  'intro:INTRO:340',
  'credits:TITLES:120',
  'endtext:TITLES:100:1',
  'chargen:CHARGEN:0',
  'chargen1:CHARGEN:1',
  'texten:LESPRED.MAP:18:0:text:en',
  'setupen:LESPRED.MAP:18:0:setup:en',
  'booken:LESPRED.MAP:18:0:book:en',
  'dialogen:CAREDBAR.MAP:127:2:dialog:en',
  'chargenen:CHARGEN:0:0:-:en',
];

function parsePosition(spec) {
  const [name, map, sector, dir, rawMode, lang] = spec.split(':');
  const mode = rawMode === '-' ? undefined : rawMode;
  return { spec: lang ? spec.split(':').slice(0, rawMode === '-' ? 4 : 5).join(':') : spec, name, map, sector, dir: dir ?? '0', automap: mode === 'map', runes: mode === 'runes', screen: mode && mode !== 'map' && mode !== 'runes' ? mode : null, lang };
}

function newestDump() {
  const dumps = readdirSync(DATA_DIR).filter((f) => /^dump\d+\.bmp$/i.test(f));
  dumps.sort((a, b) => statSync(path.join(DATA_DIR, b)).mtimeMs - statSync(path.join(DATA_DIR, a)).mtimeMs);
  return dumps[0] ? path.join(DATA_DIR, dumps[0]) : null;
}

function captureNative(pos) {
  const before = newestDump();
  const env = { ...process.env, SKELDAL_SNAP_MAP: pos.map, SKELDAL_SNAP_WAIT: process.env.SKELDAL_SNAP_WAIT ?? '6000', SKELDAL_SNAP_FREEZE: '1', SDL_AUDIODRIVER: 'dummy' };
  if (pos.sector) {
    env.SKELDAL_SNAP_SECTOR = pos.sector;
    env.SKELDAL_SNAP_DIR = pos.dir;
  }
  if (pos.automap) env.SKELDAL_SNAP_AUTOMAP = '1';
  if (pos.runes) env.SKELDAL_SNAP_RUNES = '1';
  if (pos.screen) env.SKELDAL_SNAP_SCREEN = pos.screen;
  execFileSync(NATIVE_BIN, ['-f', NATIVE_INI, ...(pos.lang ? ['-l', pos.lang] : [])], { env, stdio: 'ignore', timeout: 60000 });
  const dump = newestDump();
  if (!dump || dump === before) throw new Error(`native produced no dump for ${pos.name}`);
  const target = path.join(OUT_DIR, `native-${pos.name}.bmp`);
  renameSync(dump, target);
  return decodeNativeBmp(readFileSync(target));
}

function captureWeb(pos) {
  const target = path.join(OUT_DIR, `web-${pos.name}.png`);
  rmSync(target, { force: true });
  const url = `${DEV_URL}?snap=${encodeURIComponent(pos.spec)}${pos.lang ? `&lang=${encodeURIComponent(pos.lang)}` : ''}`;
  execFileSync(
    CHROME,
    ['--headless=new', '--no-first-run', `--user-data-dir=${path.join(OUT_DIR, 'chrome-profile')}`, `--window-size=${WIDTH},${HEIGHT}`, '--virtual-time-budget=30000', '--dump-dom', url],
    { stdio: 'ignore', timeout: 90000 },
  );
  if (!existsSync(target)) throw new Error(`web produced no snapshot for ${pos.name} (is the dev server running at ${DEV_URL}?)`);
  return decodePng(readFileSync(target));
}

function decodeNativeBmp(buf) {
  const width = buf.readInt32LE(18);
  const height = buf.readInt32LE(22);
  const offset = buf.readUInt32LE(10);
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const base = offset + (height - 1 - y) * width * 3;
    for (let x = 0; x < width; x++) {
      const b0 = buf[base + 3 * x];
      const g0 = buf[base + 3 * x + 1];
      const r0 = buf[base + 3 * x + 2];
      const i = (r0 << 8) | (((g0 >> 2) & 7) << 5) | (b0 >> 3);
      const o = (y * width + x) * 3;
      rgb[o] = Math.floor((((i >> 10) & 31) * 255) / 31);
      rgb[o + 1] = Math.floor((((i >> 5) & 31) * 255) / 31);
      rgb[o + 2] = Math.floor(((i & 31) * 255) / 31);
    }
  }
  return { width, height, rgb };
}

function decodePng(buf) {
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    }
    if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const rgb = new Uint8Array(width * height * 3);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = Uint8Array.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[x] = (line[x] + add) & 255;
    }
    for (let x = 0; x < width; x++) {
      for (let ch = 0; ch < 3; ch++) rgb[(y * width + x) * 3 + ch] = line[x * bpp + ch];
    }
    prev = line;
  }
  return { width, height, rgb };
}

function encodePng(width, height, rgb) {
  const rows = [];
  for (let y = 0; y < height; y++) {
    rows.push(Buffer.from([0]));
    rows.push(Buffer.from(rgb.subarray(y * width * 3, (y + 1) * width * 3)));
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes) => {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'ascii');
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function compare(name, native, web) {
  const side = new Uint8Array(WIDTH * 3 * HEIGHT * 3);
  const diff = new Uint8Array(WIDTH * HEIGHT * 3);
  let differing = 0;
  let viewportDiffering = 0;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const o = (y * WIDTH + x) * 3;
      let delta = 0;
      for (let ch = 0; ch < 3; ch++) delta = Math.max(delta, Math.abs(native.rgb[o + ch] - web.rgb[o + ch]));
      const differs = delta > TOLERANCE;
      if (differs) {
        differing++;
        if (y >= VIEWPORT.y && y < VIEWPORT.y + VIEWPORT.height) viewportDiffering++;
      }
      const gray = (native.rgb[o] + native.rgb[o + 1] + native.rgb[o + 2]) / 9;
      diff[o] = differs ? 255 : gray;
      diff[o + 1] = differs ? 0 : gray;
      diff[o + 2] = differs ? 0 : gray;
      for (let ch = 0; ch < 3; ch++) {
        const row = y * WIDTH * 3 * 3;
        side[row + x * 3 + ch] = native.rgb[o + ch];
        side[row + (WIDTH + x) * 3 + ch] = web.rgb[o + ch];
        side[row + (2 * WIDTH + x) * 3 + ch] = diff[o + ch];
      }
    }
  }
  writeFileSync(path.join(OUT_DIR, `compare-${name}.png`), encodePng(WIDTH * 3, HEIGHT, side));
  return {
    name,
    viewport: (viewportDiffering / (WIDTH * VIEWPORT.height)) * 100,
    full: (differing / (WIDTH * HEIGHT)) * 100,
  };
}

function main() {
  if (!NATIVE_BIN || !NATIVE_INI) {
    console.error('Set SKELDAL_NATIVE_BIN (native build with the snapshot hook) and SKELDAL_NATIVE_INI.');
    process.exit(2);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const positions = (process.argv.length > 2 ? process.argv.slice(2) : DEFAULT_POSITIONS).map(parsePosition);
  const results = positions.map((pos) => compare(pos.name, captureNative(pos), captureWeb(pos)));
  for (const r of results) {
    console.log(`${r.name.padEnd(12)} viewport ${r.viewport.toFixed(1).padStart(5)}%   full ${r.full.toFixed(1).padStart(5)}%   .snapshots/compare-${r.name}.png`);
  }
}

main();
