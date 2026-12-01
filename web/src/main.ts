import { createScreenCanvas } from './platform/canvas-context';
import { installFullscreenToggle } from './platform/fullscreen';
import { imageDataToCanvas } from './game/portraits';
import { attachMouseCursor, H_MS_DEFAULT, H_MS_SOUBOJ, H_MS_WHO, H_MS_ZARE, mouseSetDefault, registerCursor } from './platform/mouse-cursor';
import { pickDDLFile } from './platform/asset-source';
import { LOGO_FRAMES, rozdily, runMainMenu, type MainMenuAssets } from './game/main-menu';
import { runCharacterCreation, type CharacterCreationAssets, type ChargenFonts } from './game/character-creation';
import { drawAlignedText, fontColors, parseBitmapFont } from './gfx/bitmap-font';
import { runDungeonView, type ArrowButton, type DungeonChromeAssets, type DungeonTextureSet, type DungeonViewHandle, type BookFiles, type HumanSprites, type IndexedSprite, type MagicData, type MapLoader, type ScriptWorld } from './game/dungeon-view';
import type { ItemDef } from './game/items';
import type { InventoryAssets } from './game/inventory-view';
import type { Direction } from './game/dungeon';
import { createCharacter, type Character } from './game/party';
import { parsePostavyDat, parsePostavyRunes, withFullStrength } from './game/postavy';
import { countLegacySpells, parseLegacySpellTable, SPELL_RECORD_SIZE } from './game/spells';
import type { RuneAssets } from './game/rune-bar';
import { parseSoundTable } from './audio/sound-bank';
import { SoundSystem } from './audio/sndandmus';
import { applySoundSettings, SoundDevice } from './audio/sound-device';
import { attachWebAudio, createMusicLoader } from './audio/web-audio';
import type { HotspotMask } from './gui/hotspot-mask';
import { openDDLArchive, type DDLArchive } from './formats/ddl-archive';
import { A_OPEN_CLOSE, parseMapFile, SD_HAS_NICHE, type DungeonMap } from './formats/map-file';
import { parseItemsFile, type ItemsFile } from './formats/items-file';
import { decodeIcon, iconLibName } from './game/item-icons';
import { orientWallTextures } from './game/wall-textures';
import { decodeRunningSumCipher, kamenickyToUnicode, parseEncFile, parseStringList } from './formats/enc-file';
import { decodePcx, flipImageDataHorizontally, pcxToImageData } from './codecs/pcx';
import { getAllSavegames, getCurrentCampaign, getSavegameName, loadGameFile, loadSettingsInto, memoryStorage, migrateLegacySave, readSaveFile, restoreGlobals, setSaveFolder, setSaveStorage, type DungeonSave } from './game/save';
import { runLoadMenu } from './game/saveload-screen';
import { parseCombItems } from './game/inventory';
import { createScriptGlobals } from './game/map-script';
import { createMapStore, deserializeStore } from './game/map-state';
import { parseSnapshotParam, snapshotTicks, SPECIAL_SNAPSHOTS, uploadSnapshot, type SnapshotRequest } from './platform/snapshot';
import { computeAttributeRanges } from './game/attribute-wheel';
import type { BackmapTexture } from './engine/automap';
import type { IndexedImage } from './gui/primitives';
import { patchStringTable } from './game/texty';
import { Book } from './game/book';
import { defaultSettings, type GameSettings } from './game/setup-screen';
import { hiColorTexture, paletteShadow, rgb888, shadedTexture, type HiColorTexture, type MobSprites, type Rgb, type ShadedTexture, type SpriteFrame, type View3dTextures } from './engine/view3d';
import { parseLegacyMobTable, parseMobPlacements, type Mob } from './game/mobs';
import { loadDialogInfo, parseDialogData } from './game/dialogs';
import { loadSavedShops, parseShops } from './game/shops';
import { decodeHiPicture } from './game/dialog-screen';
import { anySave } from './game/save';
import { imageToScreen, playAnimation } from './video/video-player';
import { konecHry, runTitles, type TitlesEnv } from './game/titles';
import { bar32, zalamovani } from './gui/primitives';
import { fnv1aHash, langLoad, langPatchStringTable, langReplacePathIfExists, noLang, stringTableFind, type LangSource } from './game/lang';
import { advPatchConfig, adventureSaveFolder, configurePathtable, DEFAULT_MAP, readConfig, type PathsSection, type PathTable } from './game/advconfig';
import { chainDDLArchives } from './formats/ddl-archive';
import { hasMacroAction, loadLevelTargets, loadMacros, MA, musicTextIndexes } from './game/macros';
import { iniGetBoolean } from './platform/ini';
import { attachJoystick, isJoystickEnabled, isJoystickUsed, joystickConfig } from './platform/joystick';

const soundDevice = new SoundDevice();
const musicLoader = createMusicLoader(async (name) => {
  const res = await fetch(`/dev-data/music/${name}`);
  return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
});
let soundSystem: SoundSystem | null = null;
let dungeonSessions = 0;

function muteMenuTracks(): void {
  soundSystem?.muteAllTracks(false);
}

let START_MAP = DEFAULT_MAP;
let minimapEnabled = false;
let lang: LangSource = noLang();
let pathTable: PathTable = configurePathtable(new Map());

function getAppRoot(): HTMLElement {
  const el = document.getElementById('app');
  if (!el) throw new Error('#app root missing');
  return el;
}

const app = getAppRoot();
installFullscreenToggle(window, document.documentElement);

// Dev convenience: vite.config.ts serves the developer's own local
// data/SKELDAL.DDL at this path (dev server only, never in a production
// build). Falls back to the manual file picker when it's not there.
async function tryAutoLoadDDL(): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch('/dev-data/SKELDAL.DDL');
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

// Same dev-only convenience for the starting map — .MAP files live loose
// under data/maps/, not inside SKELDAL.DDL. No production fallback yet (the
// real OPFS-backed intake in #2 will cover maps too); if this 404s we just
// don't offer to enter the dungeon.
async function tryAutoLoadMap(name: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(`/dev-data/maps/${name}`);
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

function showLoadPrompt(): Promise<void> {
  return new Promise((resolve) => {
    app.replaceChildren();
    const button = document.createElement('button');
    button.textContent = 'Load SKELDAL.DDL…';
    button.addEventListener(
      'click',
      () => {
        resolve();
      },
      { once: true },
    );
    app.appendChild(button);
  });
}

async function getArchive(): Promise<DDLArchive> {
  const patches: DDLArchive[] = [];
  if (pathTable.patchFile) {
    const patch = await fetchDevData(pathTable.patchFile);
    if (!patch) throw new Error(`Can't open resource file (adv_patch): ${pathTable.patchFile}`);
    patches.push(openDDLArchive(patch.slice().buffer));
  }
  const gfx = await langReplacePathIfExists(lang, 'gfx.ddl');
  if (gfx) patches.push(openDDLArchive(gfx.slice().buffer));
  const auto = await tryAutoLoadDDL();
  if (auto) return chainDDLArchives([...patches, openDDLArchive(auto)]);

  await showLoadPrompt();
  const file = await pickDDLFile();
  return chainDDLArchives([...patches, openDDLArchive(await file.arrayBuffer())]);
}

async function configureStart(query: URLSearchParams): Promise<boolean> {
  minimapEnabled = iniGetBoolean(query.get('exploration_minimap'), 0) !== 0;
  const adventurePath = query.get('adv');
  const langPath = query.get('lang');
  if (adventurePath) {
    const adv = await fetchDevData(adventurePath);
    if (!adv) {
      showPlaceholder(createScreenCanvas(app), `Failed to open adventure configuration: ${adventurePath}`);
      return false;
    }
    const sec: PathsSection = new Map();
    advPatchConfig(sec, readConfig(new TextDecoder('latin1').decode(adv)));
    pathTable = configurePathtable(sec);
    START_MAP = pathTable.defaultMap;
    setSaveFolder(adventureSaveFolder(adventurePath));
  } else if (langPath) {
    const folder = `lang/${langPath}`;
    lang = { folder, fetch: fetchDevData };
  }
  return true;
}

function decodeIfPresent(archive: DDLArchive, name: string, transparentIndex?: number): ImageData | undefined {
  const raw = archive.extract(name);
  return raw ? pcxToImageData(decodePcx(raw, transparentIndex !== undefined ? { transparentIndex } : {})) : undefined;
}

// MENUVOL5.PCX/CHARGENM.PCX are never rendered in the real engine — pure
// per-pixel hit-test data (see gui/hotspot-mask.ts's header comment).
// Decoded once for the raw palette-index array; the rgba/colorkey side of
// decodePcx's output is irrelevant here and discarded.
function loadHotspotMaskIfPresent(archive: DDLArchive, name: string): HotspotMask | undefined {
  const raw = archive.extract(name);
  if (!raw) return undefined;
  const { width, height, indices } = decodePcx(raw);
  return { width, height, indices };
}

function loadMenuAssets(archive: DDLArchive): MainMenuAssets {
  const assets: MainMenuAssets = {};
  const background = decodeIfPresent(archive, 'MAINMENU.PCX');
  if (background) assets.background = background;
  const logoImage = decodeIfPresent(archive, 'LOGO00.PCX');
  if (logoImage) assets.logo = { image: logoImage, y: 56 };
  const hotspotMask = loadHotspotMaskIfPresent(archive, 'MENUVOL5.PCX');
  if (hotspotMask) assets.hotspotMask = hotspotMask;
  const buttonFrames = [0, 1, 2, 3, 4].map((i) => decodeIfPresent(archive, `MENUVOL${i}.PCX`));
  if (buttonFrames.every((f) => f)) assets.buttonFrames = buttonFrames as ImageData[];
  const logoFrames = loadLogoFrames(archive);
  if (logoFrames) assets.logoFrames = logoFrames;
  const versionFont = archive.extract('FONT5X8.FON');
  if (versionFont) assets.version = { font: parseBitmapFont(versionFont), text: `Version: ${import.meta.env.SKELDAL_VERSION}` };
  return assets;
}

function loadLogoFrames(archive: DDLArchive): ImageData[] | undefined {
  const raw0 = archive.extract('LOGO00.PCX');
  if (!raw0) return undefined;
  const origin = decodePcx(raw0);
  const frames = [pcxToImageData(origin)];
  for (let i = 1; i < LOGO_FRAMES; i++) {
    const raw = archive.extract(`LOGO${String(i).padStart(2, '0')}.PCX`);
    if (!raw) return undefined;
    const image = decodePcx(raw);
    frames.push(rozdily(origin.indices, image.indices, raw.subarray(raw.length - 768), image.width, image.height));
  }
  return frames;
}

function loadChargenFonts(archive: DDLArchive): ChargenFonts | undefined {
  const load = (name: string) => {
    const raw = archive.extract(name);
    return raw ? parseBitmapFont(raw) : undefined;
  };
  const tiny = load('TINY.FON');
  const font6 = load('FONT6X9.FON');
  const font7 = load('SADA7.FON');
  const litt = load('FONT4X8.FON');
  const symbols = load('IKONES.FON');
  if (!tiny || !font6 || !font7 || !litt || !symbols) return undefined;
  return { tiny, font6, font7, litt, symbols };
}

function loadCharacterCreationAssets(archive: DDLArchive): CharacterCreationAssets {
  const assets: CharacterCreationAssets = {};
  const topbar = decodeIfPresent(archive, 'TOPBAR_P.PCX');
  if (topbar) assets.topbar = topbar;
  const deskPanel = decodeIfPresent(archive, 'POSTAVY.PCX');
  if (deskPanel) assets.deskPanel = deskPanel;
  // Small sprite-style asset (17x17), same colorkey convention as CHAR*.PCX
  // body sprites — verified by pixel-count survey: index 0 is 29% of the
  // image (a pure red painted into that slot, not the blue CHAR sprites use,
  // but the reserved index is the same).
  const pearl = decodeIfPresent(archive, 'PERLA.PCX', 0);
  if (pearl) assets.pearl = pearl;
  const arch = decodeIfPresent(archive, 'IOBLOUK.PCX');
  if (arch) assets.arch = arch;
  const svitek = decodeIfPresent(archive, 'SVITEK.PCX');
  if (svitek) assets.svitek = svitek;
  const hotspotMask = loadHotspotMaskIfPresent(archive, 'CHARGENM.PCX');
  if (hotspotMask) assets.hotspotMask = hotspotMask;
  const pearlMask = loadHotspotMaskIfPresent(archive, 'PERLA.PCX');
  if (pearlMask) assets.pearlMask = pearlMask;
  const desk = decodeIfPresent(archive, 'DESK.PCX');
  if (desk) assets.desk = desk;
  const okno = decodeIfPresent(archive, 'OKNO.PCX');
  if (okno) assets.okno = okno;
  const buttonPanel = decodeIfPresent(archive, 'CHARGEN.PCX', 0);
  if (buttonPanel) assets.buttonPanel = buttonPanel;
  const buttonPanelDisabled = decodeIfPresent(archive, 'CHARGENB.PCX', 0);
  if (buttonPanelDisabled) assets.buttonPanelDisabled = buttonPanelDisabled;
  const faces = loadFaces(archive);
  if (faces.size > 0) assets.faces = faces;
  const fonts = loadChargenFonts(archive);
  if (fonts) assets.fonts = fonts;
  const bold = archive.extract('SADA16.FON');
  if (bold) assets.bold = parseBitmapFont(bold);
  const wintxtr = loadIndexedImage(archive, 'WINTXTR.PCX');
  if (wintxtr) assets.wintxtr = wintxtr;

  const bodySprites = new Map<number, ImageData>();
  for (let i = 0; i < 8; i++) {
    const name = `CHAR${i.toString(16).padStart(2, '0').toUpperCase()}.PCX`;
    const raw = archive.extract(name);
    if (raw) bodySprites.set(i, pcxToImageData(decodePcx(raw, { transparentIndex: 0 })));
  }
  if (bodySprites.size > 0) assets.bodySprites = bodySprites;

  return assets;
}

// TSECTOR.floor/ceil and TSTENA.prim are 1-based indices into the map's own
// embedded filename list (realgame.c: prepare_graphics); 0 means "none".
// Some slots in that list point at EMPTY.PCX — a 10x10 solid-white sentinel
// image, not real art — meaning "this side has no texture" (e.g. a
// decoration wall with nothing on its flank). It must be skipped here so
// affected sides fall through to "no texture" rendering instead of a
// stretched white rectangle.
const EMPTY_TEXTURE_NAME = 'EMPTY.PCX';

function loadTextureSet(
  archive: DDLArchive,
  names: readonly string[],
  transparentIndex?: number | number[],
  doubleKeyIndices?: ReadonlySet<number>,
): ReadonlyMap<number, ImageData> {
  const textures = new Map<number, ImageData>();
  names.forEach((name, i) => {
    if (name.toUpperCase() === EMPTY_TEXTURE_NAME) return;
    const raw = archive.extract(name);
    if (!raw) return;
    const key = i + 1;
    const options =
      typeof transparentIndex === 'number' && doubleKeyIndices?.has(key)
        ? { transparentIndex: [0, transparentIndex] }
        : transparentIndex !== undefined
          ? { transparentIndex }
          : {};
    textures.set(key, pcxToImageData(decodePcx(raw, options)));
  });
  return textures;
}

// Wall/decoration textures (main + side sets) reserve palette index 1 as a
// colorkey background — verified across 102 real textures in LESPRED.MAP:
// index 1's share is either exactly 0% (unused, full-bleed art) or >11%
// (clearly the reserved background), never in between. Floor/ceiling strips
// don't use this convention (confirmed full-bleed).
const WALL_TRANSPARENT_INDEX = 1;

// The left/right ("B"/"C") side-wall texture set additionally reserves index
// 0 as a second, always-on background matte — unlike the main bank (where
// a second index is only reserved for specific niche/door textures, see
// below), every side-wall asset checked reserves it, at whatever share it
// happens to need (0% up to ~10%): confirmed solid-color matte via direct
// decode on the forest scene's LES1W01B/C.PCX and LES1W02B/C.PCX (the
// "trees are upside down" report turned out to be this: the raw art is
// correctly oriented, but index 0's un-punched red bled through in gaps
// between trunks) and, independently, on an indoor door's side view
// (LES1A05B.PCX, LES1A01B.PCX) showing the same matte behind the door gap.
// Low-single-digit shares (e.g. LES1A11C.PCX at 0.1%) show no visible red
// at all once punched, so applying this unconditionally across the whole
// bank is safe.
const SIDE_WALL_TRANSPARENT_INDICES = [0, WALL_TRANSPARENT_INDEX];

// A niche-flagged side's own front-wall texture reserves a
// *second* colorkey index (0) on top of the
// usual wall/decoration one (1) — verified against LES1A23A.PCX, where
// index 0 is a separately-painted red "background" covering 27% of the
// image, distinct from index 1's colorkey. A door's frame sequence needs
// the same treatment — verified against LES1A17A.PCX (the sector 14/15
// door's fully-open frame): its doorway opening is index 0 too, 20% of the
// image, alongside the usual index-1 colorkey around the frame
// (LES1A11A.PCX, the closed frame, only uses index 1 — there's no opening
// to punch out yet). Since the door now animates through every
// intermediate frame (game/animation.ts, Phase A3), every frame in its
// sequence (secAnim's low nibble = frame count) gets the double key, not
// just the two ends. Only the main-texture set needs this: both niches and
// doors only ever render through draw_basic_sector's front-facing branch
// (dirs[1]), never as a left/right side wall.
//
// The niche branch originally only added `prim + (primAnim >> 4)` — the
// single frame that happened to be current at map-load time — instead of
// every frame in the cycle. The start room's table has a genuinely
// animated candle (SD_PRIM_ANIM, 4 frames), so only 1 of its 4 textures
// ever got the second colorkey; the other 3 flashed their un-punched red
// background on screen as the animation cycled through them — this was
// the "occasional red flicker near the candle" report. Fixed by covering
// the whole frame range (primAnim's low nibble = frame count), same as
// the door branch already did.
function doubleColorkeyMainTextureIndices(map: DungeonMap): ReadonlySet<number> {
  const indices = new Set<number>();
  for (const side of map.sides) {
    if ((side.oblouk & SD_HAS_NICHE) !== 0 && side.prim !== 0) {
      const frameCount = side.primAnim & 0xf;
      for (let offset = 0; offset <= frameCount; offset++) indices.add(side.prim + offset);
    }
    if (side.action === A_OPEN_CLOSE && side.sec !== 0) {
      const frameCount = side.secAnim & 0xf;
      for (let offset = 0; offset <= frameCount; offset++) indices.add(side.sec + offset);
    }
  }
  return indices;
}

// show_cel2's rev==2 branch always mirrors the OBL2_NUM (right-arch) bank's
// screen-write direction, unconditionally (see codecs/pcx.ts's flipImageDataHorizontally). Applied
// to every entry in the bank once, at load time.
function flipTextureSetHorizontally(textures: ReadonlyMap<number, ImageData>): ReadonlyMap<number, ImageData> {
  const flipped = new Map<number, ImageData>();
  for (const [key, image] of textures) flipped.set(key, flipImageDataHorizontally(image));
  return flipped;
}

// ITEMS.DAT's item sprites are drawn exclusively through engine1.c's
// enemy_draw (game/engine2.c), whose per-pixel blit treats raw palette
// index 0 as unconditionally transparent — a fixed engine behavior for this
// draw path, not a per-asset judgment call like WALL_TRANSPARENT_INDEX.
const ITEM_TRANSPARENT_INDEX = 0;

function loadItemTextures(archive: DDLArchive, itemAppearance: readonly (string | null)[]): ReadonlyMap<number, ImageData> {
  const textures = new Map<number, ImageData>();
  itemAppearance.forEach((name, i) => {
    if (!name) return;
    const raw = archive.extract(name);
    if (!raw) return;
    textures.set(i + 1, pcxToImageData(decodePcx(raw, { transparentIndex: ITEM_TRANSPARENT_INDEX })));
  });
  return textures;
}

function loadRasterSet<T>(archive: DDLArchive, names: readonly (string | null)[], build: (width: number, height: number, indices: Uint8Array, palette: Uint8Array) => T): ReadonlyMap<number, T> {
  const textures = new Map<number, T>();
  names.forEach((name, i) => {
    if (!name || name.toUpperCase() === EMPTY_TEXTURE_NAME) return;
    const raw = archive.extract(name);
    if (!raw) return;
    const { width, height, indices } = decodePcx(raw);
    textures.set(i + 1, build(width, height, indices, raw.subarray(raw.length - 768)));
  });
  return textures;
}

const MOB_ZNAKY = 'FLBLCH';
const COL_SIZE = 776;

function mapMobTemplates(map: DungeonMap, enemyTemplates: readonly Mob[]): readonly Mob[] {
  return map.mobTemplates ? parseLegacyMobTable(map.mobTemplates) : enemyTemplates;
}

function loadMobSprites(archive: DDLArchive, template: Mob, fade: Rgb): MobSprites | undefined {
  const seqRaw = archive.extract(`${template.mobsName}.SEQ`);
  const colRaw = archive.extract(`${template.mobsName}.COL`);
  if (!seqRaw || !colRaw) return undefined;
  const seq = new TextDecoder('latin1').decode(seqRaw);
  const lines = seq.split('\n');
  const frames: (SpriteFrame | undefined)[] = [];
  for (let i = 0; i < 6; i++) {
    const line = lines[i] ?? '';
    let cursor = 0;
    const count = template.animCounts[i] ? template.animCounts[i]! : template.animCounts[0]!;
    const znak = template.animCounts[i] ? MOB_ZNAKY[i]! : MOB_ZNAKY[0]!;
    for (let j = 0; j < 16; j++) {
      if (j > count) {
        frames.push(undefined);
        continue;
      }
      const raw = archive.extract(`${template.mobsName}${znak}${line[cursor++] ?? ''}.PCX`);
      if (!raw) {
        frames.push(undefined);
        continue;
      }
      const { width, height, indices } = decodePcx(raw);
      frames.push({ width, height, pixels: indices });
    }
  }
  const palettes: Uint16Array[] = [];
  for (let offset = 8; offset + 768 <= colRaw.length; offset += COL_SIZE) palettes.push(paletteShadow(colRaw.subarray(offset, offset + 768), fade));
  return { frames, palettes };
}

function loadMobSpriteSet(archive: DDLArchive, map: DungeonMap, enemyTemplates: readonly Mob[]): ReadonlyMap<string, MobSprites> {
  const sprites = new Map<string, MobSprites>();
  const templates = mapMobTemplates(map, enemyTemplates);
  for (const placement of map.mobPlacements ? parseMobPlacements(map.mobPlacements) : []) {
    const template = templates.find((t) => t.cisloVzoru === placement.templateNumber);
    if (!template || sprites.has(template.mobsName)) continue;
    const loaded = loadMobSprites(archive, template, map.fadeColor);
    if (loaded) sprites.set(template.mobsName, loaded);
  }
  return sprites;
}

function loadRasterTextures(archive: DDLArchive, map: DungeonMap, itemAppearance: readonly (string | null)[], enemyTemplates: readonly Mob[] = [], flightTextures: readonly string[] = [], itemShiftups: readonly number[] = []): View3dTextures {
  const fade: Rgb = map.fadeColor;
  const shaded = (names: readonly (string | null)[]): ReadonlyMap<number, ShadedTexture> =>
    loadRasterSet(archive, names, (width, height, indices, palette) => shadedTexture(width, height, indices, palette, fade));
  const hiColor = (names: readonly string[]): ReadonlyMap<number, HiColorTexture> => loadRasterSet(archive, names, hiColorTexture);
  return {
    main: shaded(map.mainTextures),
    left: shaded(map.leftTextures),
    right: shaded(map.rightTextures),
    archLeft: shaded(map.archLeftTextures),
    archRight: shaded(map.archRightTextures),
    item: shaded(itemAppearance),
    itemShiftup: (j) => itemShiftups[j - 1],
    floor: hiColor(map.floorTextures),
    ceil: hiColor(map.ceilTextures),
    mobs: loadMobSpriteSet(archive, map, enemyTemplates),
    fly: shaded(flightTextures),
    kill: Array.from({ length: 10 }, (_, i) => `KILL${String(i).padStart(2, '0')}.PCX`).map((name) => shaded([name]).get(1)).filter((t): t is ShadedTexture => t !== undefined),
    telep: Array.from({ length: 14 }, (_, i) => `TELEP${String(i).padStart(2, '0')}.PCX`).map((name) => shaded([name]).get(1)).filter((t): t is ShadedTexture => t !== undefined),
    arma: Array.from({ length: 13 }, (_, i) => `ARMA${String(i).padStart(2, '0')}.PCX`).map((name) => shaded([name]).get(1)).filter((t): t is ShadedTexture => t !== undefined),
    boat: Array.from({ length: 8 }, (_, i) => `LESDA2${i + 1}A.PCX`).map((name) => shaded([name]).get(1)).filter((t): t is ShadedTexture => t !== undefined),
  };
}

function loadDungeonTextures(archive: DDLArchive, map: DungeonMap, itemAppearance: readonly (string | null)[], enemyTemplates: readonly Mob[] = [], flightTextures: readonly string[] = [], itemShiftups: readonly number[] = []): DungeonTextureSet {
  const doubleKey = doubleColorkeyMainTextureIndices(map);
  return orientWallTextures({
    raster: loadRasterTextures(archive, map, itemAppearance, enemyTemplates, flightTextures, itemShiftups),
    main: loadTextureSet(archive, map.mainTextures, WALL_TRANSPARENT_INDEX, doubleKey),
    left: loadTextureSet(archive, map.leftTextures, SIDE_WALL_TRANSPARENT_INDICES),
    right: loadTextureSet(archive, map.rightTextures, SIDE_WALL_TRANSPARENT_INDICES),
    floor: loadTextureSet(archive, map.floorTextures),
    ceil: loadTextureSet(archive, map.ceilTextures),
    // OBL_NUM/OBL2_NUM (decorative arch overlay) banks — verified against
    // LES1W06B/C.PCX to reserve the same second colorkey index (0) as the
    // ordinary side-wall bank (SIDE_WALL_TRANSPARENT_INDICES), not the
    // niche/door-only double-key convention.
    archLeft: loadTextureSet(archive, map.archLeftTextures, SIDE_WALL_TRANSPARENT_INDICES),
    archRight: flipTextureSetHorizontally(loadTextureSet(archive, map.archRightTextures, SIDE_WALL_TRANSPARENT_INDICES)),
    item: loadItemTextures(archive, itemAppearance),
  });
}

const ARROW_STRIP_FILES: readonly [ArrowButton, string][] = [
  ['forward', 'SIPKY_S.PCX'],
  ['back', 'SIPKY_J.PCX'],
  ['strafeLeft', 'SIPKY_Z.PCX'],
  ['strafeRight', 'SIPKY_V.PCX'],
  ['turnLeft', 'SIPKY_SZ.PCX'],
  ['turnRight', 'SIPKY_SV.PCX'],
];

function loadFaces(archive: DDLArchive): Map<number, ImageData> {
  const faces = new Map<number, ImageData>();
  for (let i = 0; i < 16; i++) {
    const face = decodeIfPresent(archive, `XICHT${i.toString(16).padStart(2, '0').toUpperCase()}.PCX`, 0);
    if (face) faces.set(i, face);
  }
  return faces;
}

function loadDungeonChromeAssets(archive: DDLArchive, deskPanel: ImageData | undefined): DungeonChromeAssets {
  const assets: DungeonChromeAssets = {};
  const topbar = decodeIfPresent(archive, 'TOPBAR.PCX');
  if (topbar) assets.topbar = topbar;
  const dpad = decodeIfPresent(archive, 'SIPKY.PCX');
  if (dpad) assets.dpad = dpad;
  const arrowStrips: Partial<Record<ArrowButton, ImageData>> = {};
  for (const [button, name] of ARROW_STRIP_FILES) {
    const strip = decodeIfPresent(archive, name, 0);
    if (strip) arrowStrips[button] = strip;
  }
  assets.arrowStrips = arrowStrips;
  const compass = decodeIfPresent(archive, 'KOMPAS.PCX');
  if (compass) assets.compass = compass;
  const desk = decodeIfPresent(archive, 'DESK.PCX');
  if (desk) assets.desk = desk;
  const okno = decodeIfPresent(archive, 'OKNO.PCX');
  if (okno) assets.okno = okno;
  const lodka = decodeIfPresent(archive, 'LODKA.PCX', 0);
  if (lodka) assets.lodka = lodka;
  const fx = decodeIfPresent(archive, 'FX.PCX', 0);
  if (fx) assets.fx = fx;
  const death = decodeIfPresent(archive, 'DEATH.PCX', 0);
  if (death) assets.death = death;
  const faces = loadFaces(archive);
  if (faces.size > 0) assets.faces = faces;
  const moneyFont = archive.extract('SADA7.FON');
  if (moneyFont) assets.moneyFont = parseBitmapFont(moneyFont);
  const nameFont = archive.extract('FONT4X8.FON');
  if (nameFont) assets.nameFont = parseBitmapFont(nameFont);
  if (deskPanel) assets.deskPanel = deskPanel;
  const saveload = decodeIfPresent(archive, 'SAVELOAD.PCX');
  if (saveload) assets.saveload = saveload;
  const svitek = decodeIfPresent(archive, 'SVITEK.PCX');
  if (svitek) assets.svitek = svitek;
  const backmap = loadBackmap(archive);
  const font6Data = archive.extract('FONT6X9.FON');
  if (font6Data) assets.font6 = parseBitmapFont(font6Data);
  const litt5Data = archive.extract('FONT5X8.FON');
  if (litt5Data) assets.litt5 = parseBitmapFont(litt5Data);
  const fluteBar = loadIndexedImage(archive, 'STUPNICE.PCX');
  const fluteMask = loadHotspotMaskIfPresent(archive, 'STUPNI_M.PCX');
  const fluteTiny = archive.extract('TINY.FON');
  if (fluteBar && fluteMask && fluteTiny) assets.flute = { bar: fluteBar, mask: fluteMask, tiny: parseBitmapFont(fluteTiny) };
  const symbols = archive.extract('IKONES.FON');
  const font6 = archive.extract('FONT6X9.FON');
  const tiny = archive.extract('TINY.FON');
  const buttonPanel = decodeIfPresent(archive, 'CHARGEN.PCX', 0);
  const buttonPanelDisabled = decodeIfPresent(archive, 'CHARGENB.PCX', 0);
  const buttonMask = loadHotspotMaskIfPresent(archive, 'CHARGENM.PCX');
  const battleBar = decodeIfPresent(archive, 'SOUBOJE.PCX');
  const battleMask = loadHotspotMaskIfPresent(archive, 'M_SOUBOJ.PCX');
  const battlePress = decodeIfPresent(archive, 'SOUBOJE2.PCX', 0);
  const battleHitBadge = decodeIfPresent(archive, 'PZASAH.PCX', 0);
  const blood = ['KREVMIN.PCX', 'KREVMID.PCX', 'KREVMAX.PCX'].map((name) => decodeIfPresent(archive, name, 0));
  const fontBold = archive.extract('SADA16.FON');
  const fontLitt5 = archive.extract('FONT5X8.FON');
  if (battleBar && battleMask && fontBold && fontLitt5) {
    assets.battle = {
      bar: battleBar,
      mask: battleMask,
      bold: parseBitmapFont(fontBold),
      litt5: parseBitmapFont(fontLitt5),
      labels: [],
      ...(battlePress ? { press: battlePress } : {}),
      ...(battleHitBadge ? { hitBadge: battleHitBadge } : {}),
      blood: blood.filter((b): b is ImageData => b !== undefined),
      tiny: tiny ? parseBitmapFont(tiny) : parseBitmapFont(fontLitt5),
    };
  }
  const runeBars = ['R_OHEN.PCX', 'R_VODA.PCX', 'R_ZEME.PCX', 'R_VZDUCH.PCX', 'R_MYSL.PCX'].map((name) => decodeIfPresent(archive, name, 0));
  const runeHole = decodeIfPresent(archive, 'RUNEHOLE.PCX', 0);
  const runeMask = loadHotspotMaskIfPresent(archive, 'RUNEMASK.PCX');
  const powerBar = decodeIfPresent(archive, 'POWERBAR.PCX', 0);
  const powerLed = decodeIfPresent(archive, 'POWERLED.PCX', 0);
  if (runeBars.every((b) => b) && runeHole && runeMask && powerBar && powerLed) {
    const runes: RuneAssets = { bars: runeBars as ImageData[], hole: runeHole, mask: runeMask, powerBar, powerLed };
    const spellDef = decodeIfPresent(archive, 'SPELLDEF.PCX', 0);
    const postup = decodeIfPresent(archive, 'POSTUP.PCX', 0);
    if (spellDef) runes.spellDef = spellDef;
    if (postup) runes.postup = postup;
    assets.runes = runes;
  }
  const ramecek = loadIndexedImage(archive, 'RAMECEK.PCX');
  if (ramecek) assets.ramecek = ramecek;
  if (fontBold) assets.bold = parseBitmapFont(fontBold);
  const wintxtr = loadIndexedImage(archive, 'WINTXTR.PCX');
  if (wintxtr) assets.wintxtr = wintxtr;
  const setupDesktop = loadIndexedImage(archive, 'VOLBADES.PCX');
  const checkbox = loadIndexedImage(archive, 'CHECKBOX.PCX');
  const slider = loadIndexedImage(archive, 'VOLBASOU.PCX');
  const setupOk = loadIndexedImage(archive, 'VOLBAZPE.PCX');
  const knihaBackground = loadIndexedImage(archive, 'KNIHA.PCX');
  const knihaFont = archive.extract('KNIHA.FON');
  if (knihaBackground && knihaFont) {
    const pictures = new Map<string, IndexedImage | undefined>();
    assets.book = {
      background: knihaBackground,
      font: parseBitmapFont(knihaFont),
      picture: (name) => {
        const key = name.toUpperCase();
        if (!pictures.has(key)) pictures.set(key, loadIndexedImage(archive, key));
        return pictures.get(key);
      },
    };
  }
  if (setupDesktop && checkbox && slider && setupOk && fontBold && tiny) {
    assets.setup = { desktop: setupDesktop, checkbox, slider, ok: setupOk, bold: parseBitmapFont(fontBold), tiny: parseBitmapFont(tiny) };
  }
  if (symbols && font6 && tiny) {
    assets.automap = {
      fonts: { symbols: parseBitmapFont(symbols), font6: parseBitmapFont(font6) },
      tiny: parseBitmapFont(tiny),
      labels: [],
      ...(backmap ? { backmap } : {}),
      ...(buttonPanel ? { buttonPanel } : {}),
      ...(buttonPanelDisabled ? { buttonPanelDisabled } : {}),
      ...(buttonMask ? { buttonMask } : {}),
      ...(fontLitt5 ? { litt5: parseBitmapFont(fontLitt5) } : {}),
    };
  }
  const hiPictures = new Map<string, ImageData | undefined>();
  const hiPicture = (name: string): ImageData | undefined => {
    const key = name.toUpperCase();
    if (!hiPictures.has(key)) {
      const raw = archive.extract(key);
      hiPictures.set(key, raw ? decodeHiPicture(raw) : undefined);
    }
    return hiPictures.get(key);
  };
  const dialogBackground = loadIndexedImage(archive, 'DIALOG.PCX');
  if (dialogBackground) assets.dialog = { background: dialogBackground, picture: hiPicture };
  const shopPanel = loadIndexedImage(archive, 'SHOP.PCX');
  if (shopPanel) assets.shop = { panel: shopPanel, picture: hiPicture };
  if (tiny) {
    const pictures = new Map<string, IndexedImage | undefined>();
    assets.globmap = {
      tiny: parseBitmapFont(tiny),
      picture: (name) => {
        const key = name.toUpperCase();
        if (!pictures.has(key)) pictures.set(key, loadIndexedImage(archive, key));
        return pictures.get(key);
      },
    };
  }
  return assets;
}

function loadIndexedImage(archive: DDLArchive, name: string): IndexedImage | undefined {
  const raw = archive.extract(name);
  if (!raw) return undefined;
  const { width, height, indices } = decodePcx(raw);
  const palette = new Uint16Array(256);
  const rgb = raw.subarray(raw.length - 768);
  for (let i = 0; i < 256; i++) palette[i] = rgb888(rgb[i * 3] ?? 0, rgb[i * 3 + 1] ?? 0, rgb[i * 3 + 2] ?? 0);
  return { width, height, pixels: indices, palette };
}

function loadBackmap(archive: DDLArchive): BackmapTexture | undefined {
  const raw = archive.extract('BACKMAP.PCX');
  if (!raw) return undefined;
  const { width, height, indices } = decodePcx(raw);
  const palette = new Uint16Array(256);
  const rgb = raw.subarray(raw.length - 768);
  for (let i = 0; i < 256; i++) palette[i] = rgb888(rgb[i * 3] ?? 0, rgb[i * 3 + 1] ?? 0, rgb[i * 3 + 2] ?? 0);
  return { width, height, pixels: indices, palette };
}

async function fetchDevData(name: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(`/dev-data/${name}`);
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

async function loadVideoTitles(name: string): Promise<ReadonlyMap<number, string> | null> {
  const base = name.toUpperCase().replace(/\.[^.]*$/, '');
  const txt = await fetchDevData(`video/${base}.TXT`);
  const enc = txt ? null : await fetchDevData(`video/${base}.ENC`);
  const bytes = txt ?? (enc ? decodeRunningSumCipher(enc) : null);
  return bytes ? langPatchStringTable(parseStringList(kamenickyToUnicode(bytes)), lang, 'intro', '') : null;
}

async function playMovieSeq(ctx: CanvasRenderingContext2D, name: string, posy: number, titles?: { list: ReadonlyMap<number, string> | null; font: Uint8Array | null }): Promise<void> {
  const data = await fetchDevData(`video/${name.toUpperCase()}`);
  await playAnimation(ctx, data, { posy, sound: soundDevice, ...(titles?.list && titles.font ? { titles: titles.list, titleFont: parseBitmapFont(titles.font) } : {}) });
}

async function playAnim(ctx: CanvasRenderingContext2D, archive: DDLArchive, texts: ReadonlyMap<number, string>, animNum: number): Promise<void> {
  const name = texts.get(animNum) ?? '';
  const list = await loadVideoTitles(name);
  bar32(ctx, 0, 0, 639, 459, 0);
  await playMovieSeq(ctx, name, 60, { list, font: archive.extract('TIMESE.FON') });
}

function titlesEnv(ctx: CanvasRenderingContext2D, archive: DDLArchive): TitlesEnv | null {
  const big = archive.extract('TIMESE.FON');
  const bold = archive.extract('SADA16.FON');
  const pic = decodeIfPresent(archive, 'TITULKY.PCX');
  if (!big || !bold || !pic) return null;
  const picture = new Uint16Array(640 * 480);
  imageToScreen(pic, picture, 0);
  return { ctx, fonts: { big: parseBitmapFont(big), bold: parseBitmapFont(bold) }, picture, timerspeed: readSettings().timerspeed };
}

async function loadTitleText(name: string): Promise<Uint8Array | null> {
  const upper = name.toUpperCase();
  const langFile = await langReplacePathIfExists(lang, upper === 'TITULKY.TXT' ? 'end_titles.txt' : upper === 'ENDTEXT.TXT' ? 'epilog.txt' : name);
  if (langFile) return langFile;
  const enc = await fetchDevData(name.toUpperCase().replace(/\.[^.]*$/, '.ENC'));
  return enc ? decodeRunningSumCipher(enc) : null;
}

let systemTexts: Promise<ReadonlyMap<number, string>> | null = null;

async function readSystemTexts(): Promise<ReadonlyMap<number, string>> {
  try {
    const res = await fetch('/dev-data/POPISY.ENC');
    return res.ok ? langPatchStringTable(patchStringTable(parseEncFile(await res.arrayBuffer())), lang, 'ui.csv', '') : new Map();
  } catch {
    return new Map();
  }
}

function showLoadingPicture(ctx: CanvasRenderingContext2D, archive: DDLArchive): void {
  const raw = archive.extract('LOADING.HI');
  const image = raw ? decodeHiPicture(raw) : undefined;
  if (image) ctx.putImageData(image, 0, 0);
}

async function showJoystickInfo(ctx: CanvasRenderingContext2D, archive: DDLArchive): Promise<void> {
  const raw = archive.extract('SADA16.FON');
  if (raw) {
    const font = parseBitmapFont(raw);
    const prompt = (await loadSystemTexts()).get(0) ?? '';
    let y = 100;
    for (const line of zalamovani(font, prompt, 560).lines) {
      drawAlignedText(ctx, font, line, 320, y, 1, 1, fontColors(0x7fff));
      y += 20;
    }
  }
  let key = false;
  const onKey = (e: KeyboardEvent): void => {
    e.preventDefault();
    key = true;
  };
  window.addEventListener('keydown', onKey);
  for (let i = 0; i < 100; ++i) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (isJoystickUsed()) break;
    if (key) break;
  }
  window.removeEventListener('keydown', onKey);
}

function loadSystemTexts(): Promise<ReadonlyMap<number, string>> {
  systemTexts ??= readSystemTexts();
  return systemTexts;
}

// game/inv.c's inventory screen (Phase D2a: chrome + open/close only, see
// inventory-view.ts). Loads its own body sprites (same CHARxx.PCX/index-0
// colorkey convention as chargen's roster) rather than threading them
// through from character-creation.ts — each screen loads its own assets,
// same convention loadDungeonChromeAssets/loadDungeonTextures already use.
function loadWornSprites(archive: DDLArchive, names: readonly string[]): Map<number, ImageData> {
  const sprites = new Map<number, ImageData>();
  names.forEach((name, i) => {
    const image = decodeIfPresent(archive, name, 0);
    if (image) sprites.set(i + 1, image);
  });
  return sprites;
}

function humanSprites(archive: DDLArchive, itemsFile: ItemsFile | null): HumanSprites {
  const cache = new Map<string, IndexedSprite | undefined>();
  const load = (name: string | null | undefined): IndexedSprite | undefined => {
    if (!name) return undefined;
    if (!cache.has(name)) {
      const raw = archive.extract(name);
      if (!raw) cache.set(name, undefined);
      else {
        const { width, height, indices } = decodePcx(raw);
        cache.set(name, { width, height, indices, palette: raw.subarray(raw.length - 768) });
      }
    }
    return cache.get(name);
  };
  return {
    body: (portrait) => load(`CHAR${portrait.toString(16).padStart(2, '0').toUpperCase()}.PCX`),
    worn: (vzhled, female) => load((female ? itemsFile?.wornFemale : itemsFile?.wornMale)?.[vzhled - 1]),
    bones: load('BONES.PCX'),
  };
}

function iconLoader(archive: DDLArchive): (icon: number) => ImageData | undefined {
  const cache = new Map<number, ImageData | undefined>();
  return (icon) => {
    if (icon < 0) return undefined;
    if (!cache.has(icon)) {
      const lib = archive.extract(iconLibName(icon));
      cache.set(icon, lib ? decodeIcon(lib, icon) : undefined);
    }
    return cache.get(icon);
  };
}

function loadInventoryAssets(archive: DDLArchive, itemsFile: ItemsFile | null): InventoryAssets {
  const assets: InventoryAssets = {};
  assets.svitek = decodeIfPresent(archive, 'SVITEK.PCX');
  assets.frame = decodeIfPresent(archive, 'RAMECEK.PCX', 0);
  assets.icon = iconLoader(archive);
  if (itemsFile) {
    assets.wornMale = loadWornSprites(archive, itemsFile.wornMale);
    assets.wornFemale = loadWornSprites(archive, itemsFile.wornFemale);
  }
  const fonts = loadChargenFonts(archive);
  const bold = archive.extract('SADA16.FON');
  if (bold) assets.boldFont = parseBitmapFont(bold);
  if (fonts) assets.sheetFonts = { text: fonts.font7, symbols: fonts.symbols };
  const arch = decodeIfPresent(archive, 'IOBLOUK.PCX');
  if (arch) assets.arch = arch;
  const deskPanel = decodeIfPresent(archive, 'IDESKA.PCX');
  if (deskPanel) assets.deskPanel = deskPanel;
  const bagGrid = decodeIfPresent(archive, 'IMRIZ1.PCX');
  if (bagGrid) assets.bagGrid = bagGrid;

  const bodySprites = new Map<number, ImageData>();
  for (let i = 0; i < 8; i++) {
    const name = `CHAR${i.toString(16).padStart(2, '0').toUpperCase()}.PCX`;
    const raw = archive.extract(name);
    if (raw) bodySprites.set(i, pcxToImageData(decodePcx(raw, { transparentIndex: 0 })));
  }
  if (bodySprites.size > 0) assets.bodySprites = bodySprites;

  return assets;
}

function showPlaceholder(ctx: CanvasRenderingContext2D, message: string): void {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = '#ccc';
  ctx.font = '20px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, 40, ctx.canvas.height / 2);
}

// Same basename, .ENC extension (game/interfac.c: enc_open falls back to
// this exact substitution when no plaintext companion file exists — the
// only case this port's data has).
function encFileNameFor(mapName: string): string {
  return mapName.replace(/\.MAP$/i, '.ENC');
}

async function prefetchMapMusic(map: DungeonMap, levelTexts: ReadonlyMap<number, string>, systemTexts: ReadonlyMap<number, string>): Promise<void> {
  if (!soundSystem) return;
  const table = map.macroBlock ? loadMacros(map.macroBlock) : null;
  const later = table ? musicTextIndexes(table).map((i) => levelTexts.get(i)) : [];
  if (table && hasMacroAction(table, MA.ENDGM)) later.push(systemTexts.get(205));
  void soundSystem.prefetchMusic('macro', later);
  await soundSystem.prefetchMusic('map', [levelTexts.get(0)]);
  const next = table ? loadLevelTargets(table) : [];
  void Promise.all(next.map((name) => loadLevelTexts(name))).then((texts) => soundSystem?.prefetchMusic('next', texts.map((t) => t.get(0))));
}

const prefetchedFirstTrack = new Map<string, string>();

function prefetchFirstTrack(mapName: string, group = 'glob'): void {
  if (mapName.toUpperCase() === prefetchedFirstTrack.get(group)) return;
  prefetchedFirstTrack.set(group, mapName.toUpperCase());
  void loadLevelTexts(mapName).then((texts) => soundSystem?.prefetchMusic(group, [texts.get(0)]));
}

function readStoryPrefetching(file: string | null): string | null {
  if (!file) return null;
  const save = readSaveFile(file)?.save;
  if (save?.fileName) prefetchFirstTrack(save.fileName, 'load');
  return save?.script?.story || null;
}

async function loadLevelTexts(mapName: string): Promise<ReadonlyMap<number, string>> {
  const buffer = await tryAutoLoadMap(encFileNameFor(mapName));
  return buffer ? langPatchStringTable(parseEncFile(buffer), lang, mapName, 'map_') : new Map();
}

async function parseTranslatedMap(buffer: ArrayBuffer, mapFile: string): Promise<DungeonMap> {
  const map = parseMapFile(buffer);
  const rplc = stringTableFind(await mapNames(), fnv1aHash(mapFile));
  return rplc !== null ? { ...map, mapName: rplc.slice(0, 29) } : map;
}

let mapNamesTable: Promise<ReadonlyMap<number, string> | null> | null = null;

function mapNames(): Promise<ReadonlyMap<number, string> | null> {
  mapNamesTable ??= langLoad(lang, 'mapnames.csv');
  return mapNamesTable;
}

async function translateItems(items: ItemDef[]): Promise<void> {
  if (lang.folder === null) return;
  const table = await langLoad(lang, 'items.csv');
  if (!table) return;
  items.forEach((item, i) => {
    const trn = stringTableFind(table, i);
    if (trn === null) return;
    const sep = trn.indexOf('\n');
    if (sep !== -1) {
      item.popis = trn.slice(sep + 1).replace(/\s+$/, '').slice(0, 30);
      item.jmeno = trn.slice(0, sep).replace(/\s+$/, '').slice(0, 30);
    } else {
      item.jmeno = trn.slice(0, 30);
    }
  });
}

function loadMagicData(archive: DDLArchive, data: Uint8Array, demons: readonly Character[], spellNames: ReadonlyMap<number, string> | null): MagicData {
  const count = countLegacySpells(new DataView(data.buffer, data.byteOffset, data.byteLength));
  const names = Array.from({ length: count }, (_, i) => {
    const newName = stringTableFind(spellNames, i);
    if (newName !== null) return newName.slice(0, 26);
    const b = i * SPELL_RECORD_SIZE + 26;
    let end = b;
    while (end < b + 27 && data[end]) end++;
    return kamenickyToUnicode(data.subarray(b, end));
  });
  return { spells: parseLegacySpellTable(data, names), code: data, demons, extract: (name) => archive.extract(name) ?? undefined };
}

function bookFiles(): BookFiles {
  const cache = new Map<string, Promise<Uint8Array | null>>();
  return {
    get: (name) => {
      const key = name.toUpperCase().replace(/\.[^.]*$/, '') + '.ENC';
      let file = cache.get(key);
      if (!file && key === 'KNIHA.ENC' && lang.folder !== null) {
        file = langReplacePathIfExists(lang, 'book.txt').then((data) => data ?? tryAutoLoadMap(key).then((buffer) => (buffer ? decodeRunningSumCipher(new Uint8Array(buffer)) : null)));
        cache.set(key, file);
      }
      if (!file) {
        file = tryAutoLoadMap(key).then((buffer) => (buffer ? decodeRunningSumCipher(new Uint8Array(buffer)) : null));
        cache.set(key, file);
      }
      return file;
    },
  };
}

const SETTINGS_KEY = 'skeldal:settings';

function readSettings(): GameSettings {
  const settings = defaultSettings();
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<GameSettings>);
  } catch {
    return settings;
  }
  return settings;
}

function writeSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    return;
  }
}

async function enterDungeon(
  ctx: CanvasRenderingContext2D,
  archive: DDLArchive,
  party: readonly Character[],
  chrome: DungeonChromeAssets,
  start?: { sector: number; direction: Direction },
  mapName = START_MAP,
  onEnter?: (view: DungeonViewHandle) => void,
  mobControl?: { frozen: boolean; paused?: boolean },
  save?: DungeonSave,
  allRunes = false,
): Promise<boolean> {
  const mapBuffer = await tryAutoLoadMap(mapName);
  if (!mapBuffer) return false;
  const itemsBuffer = await tryAutoLoadMap('ITEMS.DAT');
  const itemsFile = itemsBuffer ? parseItemsFile(itemsBuffer) : null;
  if (itemsFile) await translateItems(itemsFile.items as ItemDef[]);
  const itemAppearance = itemsFile?.itemAppearance ?? [];
  const itemShiftups = (itemsFile?.items ?? []).map((it) => it.shiftup);
  const enemyBuffer = await tryAutoLoadMap('ENEMY.DAT');
  const enemyTemplates = enemyBuffer ? parseLegacyMobTable(new Uint8Array(enemyBuffer), 8) : [];
  const soundDat = await tryAutoLoadMap('SOUND.DAT');
  const sounds = soundSystem ? { system: soundSystem, table: soundDat ? parseSoundTable(new Uint8Array(soundDat)) : [] } : undefined;

  // MA_LOADL/MC_PASSFAIL map transitions (dungeon.ts's pendingTransition):
  // ITEMS.DAT is a single global catalog shared by every map (loaded once
  // by the real inv.c's load_items(), not per-map), so itemAppearance is
  // captured once here and reused for every subsequent map fetched. Each
  // map's own .ENC level texts, unlike ITEMS.DAT, are refetched per map.
  const systemTexts = await loadSystemTexts();
  const loadMap: MapLoader = async (mapName) => {
    const buffer = await tryAutoLoadMap(mapName);
    if (!buffer) return null;
    const nextMap = await parseTranslatedMap(buffer, mapName);
    const nextTexts = await loadLevelTexts(mapName);
    void prefetchMapMusic(nextMap, nextTexts, systemTexts);
    return {
      map: nextMap,
      textures: loadDungeonTextures(archive, nextMap, itemAppearance, enemyTemplates, itemsFile?.flightTextures ?? [], itemShiftups),
      levelTexts: nextTexts,
    };
  };

  const map = await parseTranslatedMap(mapBuffer, mapName);
  const textures = loadDungeonTextures(archive, map, itemAppearance, enemyTemplates, itemsFile?.flightTextures ?? [], itemShiftups);
  const levelTexts = await loadLevelTexts(mapName);
  void prefetchMapMusic(map, levelTexts, systemTexts);
  const inventoryAssets = loadInventoryAssets(archive, itemsFile);
  if (inventoryAssets.sheetFonts) inventoryAssets.sheetFonts.texts = await loadSystemTexts();
  const globals = createScriptGlobals();
  globals.flags.set((save?.script?.flags ?? []).slice(0, globals.flags.length));
  const book = new Book();
  book.load(save?.script?.book);
  const scriptWorld: ScriptWorld = { book, bookPage: 0, bookFiles: bookFiles(), fileName: mapName, systemTexts: await loadSystemTexts(), store: save?.script ? deserializeStore(save.script.store) : createMapStore(), globals };
  if (save) {
    restoreGlobals(scriptWorld, save.script);
    scriptWorld.curGroup = save.curGroup ?? 1;
    scriptWorld.story = save.script?.story ?? '';
    scriptWorld.playTime = save.script?.playTime ?? 0;
    scriptWorld.picked = save.script?.picked ?? null;
  }
  const settings = readSettings();
  if (save?.settings) {
    loadSettingsInto(settings, save.settings);
    writeSettings(settings);
  }
  const globmapBuffer = await tryAutoLoadMap('GLOBMAP.DAT');
  const combBuffer = await tryAutoLoadMap('COMBITEM.DAT');
  const combinations = combBuffer ? parseCombItems(new TextDecoder('latin1').decode(combBuffer)) : undefined;
  const [kouzlaBuffer, postavyBuffer] = await Promise.all([tryAutoLoadMap('KOUZLA.DAT'), tryAutoLoadMap('POSTAVY.DAT')]);
  const postavyText = postavyBuffer ? kamenickyToUnicode(new Uint8Array(postavyBuffer)) : '';
  if (!save) globals.runes.set(allRunes ? [0x7f, 0x7f, 0x7f, 0x7f, 0x7f] : parsePostavyRunes(postavyText));
  const templates = postavyText ? parsePostavyDat(postavyText, itemsFile?.items ?? []) : [];
  const magic = kouzlaBuffer ? loadMagicData(archive, new Uint8Array(kouzlaBuffer), templates, await langLoad(lang, 'spells.csv')) : undefined;
  scriptWorld.templates = templates;
  const [dialogsBuffer, shopsBuffer] = await Promise.all([tryAutoLoadMap('DIALOGY.DAT'), tryAutoLoadMap('SHOPS.DAT')]);
  if (dialogsBuffer) {
    scriptWorld.dialogs = parseDialogData(new Uint8Array(dialogsBuffer), await langLoad(lang, 'dialogs.csv'));
    loadDialogInfo(scriptWorld.dialogs, save?.script?.dialog);
  }
  if (shopsBuffer) {
    scriptWorld.shops = parseShops(shopsBuffer, (await langLoad(lang, 'shops.dat')) ?? undefined);
    loadSavedShops(scriptWorld.shops, save?.script?.shops);
  }
  const itemCountOrgn = itemsFile?.items.length ?? 0;
  if (itemsFile && save?.script?.items) (itemsFile.items as ItemDef[]).push(...save.script.items);
  const view = runDungeonView(
    ctx,
    { map, sector: start?.sector ?? map.startSector, direction: start?.direction ?? (map.startDirection as Direction) },
    textures,
    party.map((member) => (member.lives === undefined ? withFullStrength(member, itemsFile?.items ?? []) : member)),
    chrome,
    loadMap,
    levelTexts,
    inventoryAssets,
    { items: itemsFile?.items ?? [], enemyTemplates, ...(sounds ? { sounds } : {}), ...(mobControl ? { mobControl } : {}), script: scriptWorld, ...(globmapBuffer ? { globmap: new Uint8Array(globmapBuffer) } : {}), minimap: minimapEnabled, settings, saveSettings: writeSettings, humans: humanSprites(archive, itemsFile), itemCountOrgn, weaponAnims: itemsFile?.weaponAnims ?? [], itemSounds: itemsFile?.itemSounds ?? [], ...(combinations ? { combinations } : {}), ...(magic ? { magic } : {}), playVideo: (name, posy) => playMovieSeq(ctx, name, posy), prefetchMapMusic: prefetchFirstTrack },
  );
  dungeonSessions++;
  onEnter?.(view);
  const end = await view.result; // resolves when KONEC is clicked
  soundSystem?.muteAllTracks(true);
  if (end === 'endgame') {
    const env = titlesEnv(ctx, archive);
    if (env && soundSystem) await konecHry(env, soundSystem, scriptWorld.systemTexts.get(205) ?? null, await loadTitleText('ENDTEXT.TXT'), await loadTitleText('TITULKY.TXT'));
  }
  return true;
}

// Obnova pozice (main menu): unlike ULOŽ/OBNOV inside an active session
// (which only reposition the current live party), this reconstructs a
// whole session from scratch — there's no party in memory yet, so the
// save's own party (plain chargen-rolled stats, no equipment/combat state
// to worry about) becomes the new active one, skipping character creation
// entirely.
async function loadSavedGame(ctx: CanvasRenderingContext2D, archive: DDLArchive, chrome: DungeonChromeAssets): Promise<boolean> {
  const texts = await loadSystemTexts();
  const texty = (n: number) => texts.get(n) ?? '';
  const topbarE = decodeIfPresent(archive, 'TOPBAR_E.PCX');
  let error = false;
  for (;;) {
    const slots = getAllSavegames(getCurrentCampaign(), false).map((e) => ({ file: e.file, name: getSavegameName(e.file, texty(75)), autosave: e.autosave }));
    const file = await runLoadMenu(ctx, { ...chrome, ...(topbarE ? { topbarE } : {}), muteAllTracks: muteMenuTracks }, slots, texty, readStoryPrefetching, error);
    if (file === null) return true;
    const save = loadGameFile(file);
    if (save && save.party.length > 0) return enterDungeon(ctx, archive, save.party, chrome, { sector: save.sector, direction: save.direction as Direction }, save.fileName ?? START_MAP, undefined, undefined, save);
    error = true;
  }
}

async function loadPredefinedParty(): Promise<Character[]> {
  const [itemsBuffer, postavyBuffer] = await Promise.all([tryAutoLoadMap('ITEMS.DAT'), tryAutoLoadMap('POSTAVY.DAT')]);
  if (!itemsBuffer || !postavyBuffer) return [];
  return parsePostavyDat(kamenickyToUnicode(new Uint8Array(postavyBuffer)), parseItemsFile(itemsBuffer).items).slice(0, 6);
}

async function runSnapshot(ctx: CanvasRenderingContext2D, archive: DDLArchive, chrome: DungeonChromeAssets, snap: SnapshotRequest): Promise<void> {
  setSaveStorage(memoryStorage());
  const ranges = computeAttributeRanges(0, 0);
  const predefined = await loadPredefinedParty();
  const party = predefined.length > 0 ? predefined : [0, 1, 2].map((portrait) => createCharacter(`P${portrait + 1}`, portrait, ranges, () => 0.5));
  const start = snap.sector !== null ? { sector: snap.sector, direction: snap.direction } : undefined;
  const mobControl: { frozen: boolean; paused?: boolean } = { frozen: true, paused: true };
  await enterDungeon(ctx, archive, party, chrome, start, snap.mapName, (view) => {
    const ready = snap.screen ? view.snapshot?.(snap.screen) : undefined;
    if (snap.automap) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }));
      view.poll?.();
    }
    if (snap.runes) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F7' }));
      view.poll?.();
      const rect = ctx.canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / ctx.canvas.width, rect.height / ctx.canvas.height);
      const left = rect.left + (rect.width - ctx.canvas.width * scale) / 2;
      const top = rect.top + (rect.height - ctx.canvas.height * scale) / 2;
      ctx.canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: left + 90 * scale, clientY: top + 430 * scale }));
      view.poll?.();
    }
    void Promise.resolve(ready).then(() => {
      for (let i = snapshotTicks(snap.screen) + (snap.runes ? 1 : 0); i > 0; i--) view.tick?.();
      return uploadSnapshot(ctx.canvas, snap.name);
    }).then(() => {
      mobControl.frozen = false;
      mobControl.paused = false;
    });
  }, mobControl, undefined, true);
}

async function runSpecialSnapshot(ctx: CanvasRenderingContext2D, archive: DDLArchive, menuAssets: MainMenuAssets, chargenAssets: CharacterCreationAssets, snap: SnapshotRequest): Promise<void> {
  const texts = await loadSystemTexts();
  const n = snap.sector ?? 0;
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  if (snap.mapName === 'MENU') {
    const menu = runMainMenu(ctx, { ...menuAssets, ...(menuAssets.version ? { version: { font: menuAssets.version.font, text: 'Version: unknown' } } : {}) });
    await wait(1500);
    menu.dispose();
    const frame = menuAssets.logoFrames?.[n];
    if (frame) ctx.putImageData(frame, 0, 56);
  } else if (snap.mapName === 'INTRO') {
    const list = await loadVideoTitles(texts.get(7) ?? '');
    const font = archive.extract('TIMESE.FON');
    bar32(ctx, 0, 0, 639, 459, 0);
    const data = await fetchDevData(`video/${(texts.get(7) ?? '').toUpperCase()}`);
    await playAnimation(ctx, data, { posy: 60, sound: soundDevice, onFrame: (f) => f === n, ...(list && font ? { titles: list, titleFont: parseBitmapFont(font) } : {}) });
  } else if (snap.mapName === 'TITLES') {
    const env = titlesEnv(ctx, archive);
    if (env) await runTitles({ ...env, snapLines: n }, await loadTitleText(snap.direction === 1 ? 'ENDTEXT.TXT' : 'TITULKY.TXT'));
  } else {
    runCharacterCreation(ctx, { ...chargenAssets, texts });
    await wait(1000);
    if (n >= 1) {
      const rect = ctx.canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / ctx.canvas.width, rect.height / ctx.canvas.height);
      const left = rect.left + (rect.width - ctx.canvas.width * scale) / 2;
      const top = rect.top + (rect.height - ctx.canvas.height * scale) / 2;
      ctx.canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: left + 344 * scale, clientY: top + 45 * scale }));
      await wait(500);
    }
  }
  await uploadSnapshot(ctx.canvas, snap.name);
}

async function boot(): Promise<void> {
  if (!(await configureStart(new URLSearchParams(location.search)))) return;
  migrateLegacySave();
  const archive = await getArchive();
  const menuAssets = loadMenuAssets(archive);
  const chargenAssets = loadCharacterCreationAssets(archive);
  const dungeonChrome = loadDungeonChromeAssets(archive, chargenAssets.deskPanel);
  if (dungeonChrome.automap) {
    const texts = await loadSystemTexts();
    dungeonChrome.automap.labels = [210, 211, 212, 213].map((i) => texts.get(i) ?? '');
    if (dungeonChrome.battle) dungeonChrome.battle.labels = Array.from({ length: 64 }, (_, i) => texts.get(i) ?? '');
  }
  const ctx = createScreenCanvas(app);
  const sys = new SoundSystem(soundDevice, (name) => archive.extract(name));
  soundSystem = sys;
  applySoundSettings(soundDevice, readSettings());
  const audio = attachWebAudio(soundDevice);
  if (import.meta.env.DEV) Object.assign(window, { skeldalAudio: { device: soundDevice, system: sys, context: () => audio.context() } });

  attachMouseCursor(ctx.canvas);
  const controller = new URLSearchParams(location.search);
  const joyCfg = joystickConfig((key) => controller.get(`controller.${key}`));
  showLoadingPicture(ctx, archive);
  attachJoystick(ctx.canvas, joyCfg);
  for (const [id, name] of [[H_MS_DEFAULT, 'MSC_SIP.PCX'], [H_MS_SOUBOJ, 'MSC_X.PCX'], [H_MS_WHO, 'MSC_WHO.PCX'], [H_MS_ZARE, 'MSC_ZARE.PCX']] as const) {
    const image = decodeIfPresent(archive, name, 0);
    if (image) registerCursor(id, imageDataToCanvas(image));
  }
  mouseSetDefault(H_MS_DEFAULT);
  if (isJoystickEnabled(joyCfg)) await showJoystickInfo(ctx, archive);

  const snap = import.meta.env.DEV ? parseSnapshotParam(new URLSearchParams(location.search).get('snap')) : null;
  if (snap && SPECIAL_SNAPSHOTS.includes(snap.mapName)) {
    await runSpecialSnapshot(ctx, archive, menuAssets, chargenAssets, snap);
    return;
  }
  if (snap) {
    await runSnapshot(ctx, archive, dungeonChrome, snap);
    return;
  }

  soundDevice.musicLoader = musicLoader;
  sys.musicExists = (name) => !musicLoader.missing.has(name.toUpperCase());
  const menuTexts = await loadSystemTexts();
  chargenAssets.texts = menuTexts;
  const enterMenuMusic = (): void => {
    sys.killAllSounds();
    sys.createPlaylist(menuTexts.get(1) ?? null);
    sys.changeMusic(null);
  };
  const menuMusic = sys.prefetchMusic('menu', [menuTexts.get(1)]);
  if (!anySave()) {
    prefetchFirstTrack(START_MAP, 'start');
    await playAnim(ctx, archive, menuTexts, 7);
  }
  await menuMusic;
  enterMenuMusic();
  let openning = false;

  for (;;) {
    if (!openning) sys.changeMusic(sys.getNextMusicFromPlaylist());
    openning = true;
    mouseSetDefault(H_MS_DEFAULT);
    const { choice } = runMainMenu(ctx, menuAssets);
    const selected = await choice;

    if (selected === 0) {
      prefetchFirstTrack(START_MAP, 'start');
      const { result } = runCharacterCreation(ctx, { ...chargenAssets, muteAllTracks: muteMenuTracks });
      const party = await result;
      if (party) {
        if (!(await enterDungeon(ctx, archive, party, dungeonChrome))) {
          const names = party.map((member) => member.name).join(', ');
          showPlaceholder(ctx, `Party created: ${names} — dungeon map unavailable`);
          await new Promise((resolve) => setTimeout(resolve, 2000));
        } else {
          enterMenuMusic();
          openning = false;
        }
      }
      continue;
    }

    if (selected === 1) {
      const sessions = dungeonSessions;
      if (!(await loadSavedGame(ctx, archive, dungeonChrome))) {
        showPlaceholder(ctx, 'Nic k obnovení.');
        await new Promise((resolve) => setTimeout(resolve, 1200));
      } else if (sessions !== dungeonSessions) {
        enterMenuMusic();
        openning = false;
      }
      continue;
    }

    if (selected === 2) {
      bar32(ctx, 0, 0, 639, 479, 0);
      await playAnim(ctx, archive, menuTexts, 7);
      openning = false;
      continue;
    }

    if (selected === 3) {
      const env = titlesEnv(ctx, archive);
      if (env) await runTitles(env, await loadTitleText('TITULKY.TXT'));
      continue;
    }

    sys.killAllSounds();
    soundDevice.changeMusic(null);
    bar32(ctx, 0, 0, 639, 479, 0);
    return;
  }
}

void boot();
