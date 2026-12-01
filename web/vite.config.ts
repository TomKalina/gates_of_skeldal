import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Dev convenience only: serves the developer's own local game data straight
// from ../data so the app can auto-load it without a copyrighted asset ever
// being bundled or committed. `apply: 'serve'` means this plugin never runs
// for `vite build` — it has no effect on the production bundle.
const ALLOWED_DEV_ASSETS = new Set(['SKELDAL.DDL', 'POPISY.ENC', 'TITULKY.ENC', 'ENDTEXT.ENC', 'video/INTRO.MGF', 'video/INTRO.TXT', 'video/OUTRO.MGF']);
// .MAP files (and ITEMS.DAT, the same block-container format, same folder —
// see formats/items-file.ts) live loose under data/maps/ (skeldal.ini's
// separate `maps` path), not inside SKELDAL.DDL — allowlisted individually
// as new maps are needed. SKRETI/PLANE/CAREDBAR/SOUTESKA/P_LESY_1 are the
// real MA_LOADL/MC_PASSFAIL map-transition targets found in LESPRED.MAP's
// own A_MAPMACR data (see map-file.ts's parseMapMacros) — walking into
// the map edges those macros are attached to now actually loads them. Each
// map's own .ENC level-text file (see formats/enc-file.ts) lives right
// alongside it under the same basename.
const ALLOWED_DEV_MAPS = new Set([
  'LESPRED.MAP',
  'LESPRED.ENC',
  'ITEMS.DAT',
  'ENEMY.DAT',
  'POSTAVY.DAT',
  'KOUZLA.DAT',
  'SOUND.DAT',
  'COMBITEM.DAT',
  'SKRETI.MAP',
  'SKRETI.ENC',
  'PLANE.MAP',
  'PLANE.ENC',
  'CAREDBAR.MAP',
  'CAREDBAR.ENC',
  'SOUTESKA.MAP',
  'SOUTESKA.ENC',
  'P_LESY_1.MAP',
  'P_LESY_1.ENC',
  'BILA_VEZ.MAP',
  'BILA_VEZ.ENC',
  'JESKYNE.MAP',
  'JESKYNE.ENC',
  'LABYRINT.MAP',
  'LABYRINT.ENC',
  'LESDRIAD.MAP',
  'LESDRIAD.ENC',
  'LESZA.MAP',
  'LESZA.ENC',
  'LESZACAR.MAP',
  'LESZACAR.ENC',
  'NEVIDITE.MAP',
  'NEVIDITE.ENC',
  'PODVODOU.MAP',
  'PODVODOU.ENC',
  'PODZEMI.MAP',
  'PODZEMI.ENC',
  'PRISTAV.MAP',
  'PRISTAV.ENC',
  'P_CAR2DR.MAP',
  'P_CAR2DR.ENC',
  'P_CAR2VE.MAP',
  'P_CAR2VE.ENC',
  'P_LESY_2.MAP',
  'P_LESY_2.ENC',
  'SKELDAL.MAP',
  'SKELDAL.ENC',
  'SOPKA.MAP',
  'SOPKA.ENC',
  'VET_HORA.MAP',
  'VET_HORA.ENC',
  'LESDRIA2.ENC',
  'KNIHA.ENC',
  'GLOBMAP.DAT',
  'DIALOGY.DAT',
  'SHOPS.DAT',
]);

const ALLOWED_DEV_LANG = new Set([
  'book.txt',
  'dialogs.csv',
  'end_titles.txt',
  'epilog.txt',
  'gfx.ddl',
  'intro.csv',
  'items.csv',
  'mapnames.csv',
  'shops.csv',
  'spells.csv',
  'ui.csv',
  ...['BILA_VEZ', 'JESKYNE', 'LESDRIAD', 'LESPRED', 'LESZA', 'NEVIDITE', 'PODZEMI', 'PRISTAV', 'SKELDAL', 'SKRETI', 'SOPKA', 'VET_HORA'].map((m) => `map_${m}.csv`),
]);

const ALLOWED_DEV_MUSIC = new Set(Array.from({ length: 13 }, (_, i) => `TRACK${String(i + 1).padStart(2, '0')}.MUS`));

function serveLocalGameData(): Plugin {
  return {
    name: 'serve-local-game-data',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/dev-data', (req, res, next) => {
        const reqPath = decodeURIComponent((req.url ?? '').replace(/^\//, ''));
        const mapsMatch = /^maps\/([^/]+)$/.exec(reqPath);
        const musicMatch = /^music\/([^/]+)$/.exec(reqPath);
        const langMatch = /^lang\/(\w+)\/([^/]+)$/.exec(reqPath);
        const advMatch = /^[\w-]+\.(adv|ddl)$/i.exec(reqPath);

        let filePath: string;
        if (ALLOWED_DEV_ASSETS.has(reqPath)) {
          filePath = path.resolve(import.meta.dirname, '..', 'data', reqPath);
        } else if (mapsMatch && ALLOWED_DEV_MAPS.has(mapsMatch[1]!)) {
          filePath = path.resolve(import.meta.dirname, '..', 'data', 'maps', mapsMatch[1]!);
        } else if (musicMatch && ALLOWED_DEV_MUSIC.has(musicMatch[1]!)) {
          filePath = path.resolve(import.meta.dirname, '..', 'data', 'music', musicMatch[1]!);
        } else if (langMatch && ALLOWED_DEV_LANG.has(langMatch[2]!)) {
          filePath = path.resolve(import.meta.dirname, '..', 'lang', langMatch[1]!, langMatch[2]!);
        } else if (advMatch) {
          filePath = path.resolve(import.meta.dirname, '..', 'data', reqPath);
        } else {
          next();
          return;
        }

        readFile(filePath)
          .then((data) => {
            res.setHeader('Content-Type', 'application/octet-stream');
            res.end(data);
          })
          .catch(() => {
            res.statusCode = 404;
            res.end();
          });
      });
    },
  };
}

function receiveSnapshots(): Plugin {
  return {
    name: 'receive-snapshots',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/dev-snapshot', (req, res, next) => {
        const match = /^\/([\w-]+\.png)$/.exec(req.url ?? '');
        if (req.method !== 'POST' || !match) {
          next();
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          const dir = path.resolve(import.meta.dirname, '.snapshots');
          mkdir(dir, { recursive: true })
            .then(() => writeFile(path.join(dir, `web-${match[1]!}`), Buffer.concat(chunks)))
            .then(() => res.end('ok'))
            .catch(() => {
              res.statusCode = 500;
              res.end();
            });
        });
      });
    },
  };
}

function gitVersion(): string {
  try {
    return execFileSync('git', ['describe', '--tags', '--always'], { cwd: import.meta.dirname, encoding: 'utf8' }).trim() || 'unknown';
  } catch {
    return 'unknown';
  }
}

export default defineConfig({
  plugins: [serveLocalGameData(), receiveSnapshots()],
  define: {
    'import.meta.env.SKELDAL_VERSION': JSON.stringify(gitVersion()),
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, 'index.html'),
        krypta: path.resolve(import.meta.dirname, 'krypta.html'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
