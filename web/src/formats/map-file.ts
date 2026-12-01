import { kamenickyToUnicode } from './enc-file';
// Parser for the game's .MAP binary format (game/realgame.c: load_map /
// load_section). A .MAP is a flat sequence of tag-prefixed blocks:
//   char[8]  tag = "<BLOCK>\0"
//   int32    blockType   (one of the A_* constants below, LE)
//   int32    payloadSize (LE)
//   int32    <ignored — not a length; safe to skip, see load_section>
//   uint8[payloadSize] payload
// terminated by a block of type A_MAPEND (payload ignored).
const BLOCK_TAG = '<BLOCK>\0';
const TAG_LENGTH = 8;

// Block type tags (game/globals.h: A_* constants).
const BLOCK_SIDE_MAP = 0x8001;
const BLOCK_SECTOR_MAP = 0x8002;
const BLOCK_STR_MAIN = 0x8003;
const BLOCK_STR_LEFT = 0x8004;
const BLOCK_STR_RIGHT = 0x8005;
const BLOCK_STR_CEIL = 0x8006;
const BLOCK_STR_FLOOR = 0x8007;
const BLOCK_STR_ARC = 0x8008;
const BLOCK_MAP_INFO = 0x8009;
const BLOCK_MAP_GLOB = 0x800a;
const BLOCK_STR_ARC2 = 0x800b;
const BLOCK_MAP_ITEM = 0x800c;
const BLOCK_MAP_MACR = 0x800d;
const BLOCK_MAP_END = 0x8000;
const BLOCK_MAP_MOBS = 0x800f;
const BLOCK_MOBS = 0x8011;
const BLOCK_MAP_VYK = 0x8010;
const BLOCK_MOBSND = 0x8012;

// game/macros.c's tma_gen bitfield: `action:6, cancel:1, once:1` packed into
// byte 0, `flags:16` (the MC_* trigger mask this instruction responds to)
// spanning bytes 1-2 LE. Other TMA_* structs alias the same 3 bytes (or, for
// TMA_TEXT below, 4 — it has its own extra `pflags` byte before its
// payload) as plain `uint8_t action,flags,eflags[,pflags]` — "flags"/
// "eflags" there are just the low/high byte of this same 16-bit field, not
// two separate ones.
const MA_TEXTL = 3;
const MA_LOADL = 7;
// game/globals.h: `#define MC_PASSSUC 0x1` / `#define MC_PASSFAIL 0x2`.
// Both fire from realgame.c's step_zoom(), mutually exclusive per attempt:
// `nopass = (side.flags & SD_PLAY_IMPS); if (nopass) call_macro(sid,
// MC_PASSFAIL); else call_macro(sid,MC_PASSSUC);` — i.e. PASSFAIL is an
// "invisible" transition (the wall LOOKS solid but walking into it acts),
// PASSSUC fires on successfully walking through an ordinary open side.
// Every real MA_LOADL instruction found across this port's loadable maps
// is PASSFAIL-gated; a PASSSUC-gated map transition is a real, distinct
// case this port doesn't support yet (would need the same hook on
// *successful* movement, not just blocked attempts — canStep already
// distinguishes the two, see dungeon.ts's pendingTransition/
// passageTextTrigger for how each trigger picks its own side of that gate).
const MC_PASSSUC = 0x1;
const MC_PASSFAIL = 0x2;
// `#define MC_TOUCHSUC 0x4` — realgame.c's a_touch() fires this at the end
// (see dungeon.ts's touchFrontWall for the full early-return/gate logic
// ported alongside it). Real usage found only in SKRETI.MAP (25 of its 123
// macro instructions); zero in every other currently-loadable map.
const MC_TOUCHSUC = 0x4;

const TSTENA_SIZE = 16;
const TSECTOR_SIZE = 16;
const MAPGLOBAL_SIZE = 105;
// TMAP_EDIT_INFO (game/globals.h): short x,y,layer,flags — 8 bytes/sector,
// one entry per sector in the same order as A_SECTOR_MAP. Only `flags`
// (offset 6) is used here, for MC_SHADING.
const MAP_EDIT_INFO_SIZE = 8;
// game/globals.h: `#define MC_SHADING 0x100` ("druhe stinovani (do tmy)" —
// "second shading, toward darkness") — a per-sector override selecting
// palette_shadow's fade-to-black half instead of the default fade-to-the-
// map's-own-ambient-color half. Set by render_scene per visible sector
// (`if (map_coord[s].flags & MC_SHADING) secnd_shade=1; else secnd_shade=0;`
// game/builder.c) — real, load-bearing per-sector map data (up to 29% of
// sectors in some shipped maps), not a debug/cheat toggle.
const MC_SHADING = 0x100;

// Side (TSTENA) flag bits relevant to rendering/movement (game/globals.h).
export const SD_PLAY_IMPS = 0x2;
export const SD_TRANSPARENT = 0x80;
export const SD_PRIM_ANIM = 0x100;
export const SD_PRIM_VIS = 0x200;
export const SD_PRIM_GAB = 0x400;
export const SD_PRIM_FORV = 0x800;
export const SD_SEC_ANIM = 0x1000;
export const SD_SEC_VIS = 0x2000;
export const SD_SEC_GAB = 0x4000;
export const SD_SEC_FORV = 0x8000;
// do_action()'s trailing forward, verified set on both the sector 14 and
// sector 15 sides of the real door: `if (q->flags & SD_APPLY_2ND &&
// s->step_next[direct]) do_action(action_numb, s->step_next[direct],
// (direct+2)&3, flags, 1);` — after acting on one side, the same action
// replays on the *opposite* side of the sector across it, keeping a
// mirrored door pair in sync (open one face, the far face opens too).
export const SD_APPLY_2ND = 0x400000;
// draw_basic_sector's gate for drawing an arch-texture overlay on a side's
// front wall (game/globals.h) — separate 32-bit flags bits, NOT part of
// oblouk. Verified against real LESPRED.MAP data: 623/1204 sides have a
// non-zero oblouk&0xf (arch index), but only 218 of those also carry one of
// these flags — the other 405 have an inert, never-drawn index. Both bits
// can be set independently (a side can draw both halves at once).
export const SD_LEFT_ARC = 0x10000;
export const SD_RIGHT_ARC = 0x20000;
// realgame.c's a_touch(): "reacts on pass-through, not on touch" — a_touch
// early-returns (before even call_macro(sid,MC_TOUCHSUC)) when this is set:
// `if (q->flags & SD_PASS_ACTION) return;`. Inverted in a_pass() (`if
// (!(q->flags & SD_PASS_ACTION)) return;`), so the two are a real, mutually
// exclusive pair — a side's action either fires on walking through it or on
// touching/clicking it, never both. Zero real matches found on any
// A_OPEN_CLOSE side across every currently-loadable map (checked directly),
// so this never actually gates the known door — ported for fidelity anyway
// since a_touch's early-return logic is meaningless without it.
export const SD_PASS_ACTION = 0x40;
// a_touch(): `if (q->flags & SD_AUTOANIM) do_action(A_OPEN_CLOSE,sector,
// dir,0,1);` — fires *unconditionally on touch*, independent of this
// side's own configured `action` field, but only inside the `sec!=0 &&
// SD_SEC_VIS` branch (see dungeon.ts's touchFrontWall). Real, but the raw
// flag alone is a poor signal: it's set on ~97-100% of ALL sides in every
// shipped map (not a rare "this bumps open" marker) — properly gated on
// `sec!=0 && SD_SEC_VIS`, real bump-door counts are 0 (LESPRED/P_LESY_1),
// 65 (SKRETI), 22 (PLANE), 109 (CAREDBAR), 26 (SOUTESKA) — genuinely
// substantial once Phase D3's map transitions made those reachable.
export const SD_AUTOANIM = 0x800000;
export const SD_TRUESEE = 0x40000000;

// `oblouk` (TSTENA byte offset 2, game/globals.h's struct tstena) packs
// several unrelated sub-fields into one byte; builder.c reads them as
// `oblouk & 0xf` (an arch-texture index, gated by SD_LEFT_ARC/SD_RIGHT_ARC
// above — see GET_OBLOUK/draw_basic_sector), `oblouk & 0x10` (has this side
// got a TVYKLENEK niche attached — `if (q->oblouk & 0x10) draw_vyklenek(...)`),
// and `oblouk & SD_POSITION` (0x60, a 2-bit vertical-anchor selector for
// show_cel2's `plac`). The niche bit isn't a named constant in the source;
// SD_HAS_NICHE here is this port's own name for it (the C source calls it
// SD_RECESS).
export const SD_HAS_NICHE = 0x10;
export const SD_POSITION = 0x60;

// realgame.c's do_action() action codes (TSTENA byte offset 15, `action`).
// A_OPEN_CLOSE toggles a door: verified against LESPRED.MAP sector 14's
// east side (mirrored with sector 15's west side) — prim=0, sec=15
// (LES1A11A.PCX, a closed wooden door) with SD_PLAY_IMPS set. secAnim's
// low nibble (7 here) is the frame count (`pk`/`sk` in calc_animations,
// realgame.c) — the real engine steps the upper nibble through it one
// frame per tick (LES1A11A..17A.PCX) via SD_PRIM_FORV/SD_SEC_FORV; see
// game/animation.ts (Phase A3) for that stepper. This function only
// starts/reverses the swing (flips the FORV direction flags, matching
// do_action's A_OPEN_CLOSE case exactly) — it doesn't touch the frame or
// passability directly; those change gradually as the animation steps.
export const A_OPEN_CLOSE = 3;

export interface MapSide {
  prim: number;
  sec: number;
  flags: number;
  // Upper nibble is an animation-frame offset added to prim/sec at render
  // time (builder.c's draw_basic_sector: `q->prim + (q->prim_anim >> 4)`) —
  // verified against real data: LESPRED.MAP sector 18's west side has
  // prim=24 pointing at a 4-frame swinging-decoration sequence
  // (LES1A21A..LES1A24A.PCX at consecutive indices) and primAnim=35
  // (0x23, upper nibble 2), so the frame actually shown is prim+2, not
  // prim itself.
  primAnim: number;
  secAnim: number;
  oblouk: number;
  action: number;
  lclip?: number;
  // realgame.c's a_touch(): `delay_action(q->action,q->sector_tag,
  // q->side_tag,q->flags,0,0)` runs this side's `action` on the side named
  // by sectorTag/sideTag, NOT necessarily the touched side itself — a real
  // remote-switch mechanism (a lever touched here opening a door
  // elsewhere), not just the touched-side's own reciprocal pair. Verified
  // against every currently-loadable map: LESPRED's own known door
  // (sector 14 dir 1) tags itself to (15,3) — its real mirror pair, not a
  // self-reference — while sides where this and the touched location
  // genuinely differ number 2 (LESPRED) up to 36 (SKRETI). See
  // dungeon.ts's touchFrontWall for how the redirect is applied only to
  // the action dispatch, never to SD_AUTOANIM (which the source keeps on
  // the originally-touched sector/dir) or MC_TOUCHSUC (same).
  sectorTag: number;
  sideTag: number;
  xsec?: number;
  ysec?: number;
}

// do_action's A_OPEN_CLOSE case exactly: `if (!(q->flags & SD_PRIM_ANIM))
// q->flags ^= SD_PRIM_FORV | SD_SEC_FORV; else q->flags ^= SD_SEC_FORV;` —
// a continuously-cycling side (SD_PRIM_ANIM set, e.g. an idle swinging
// decoration) only reverses its secondary channel; a one-shot side (an
// ordinary door, SD_PRIM_ANIM unset) reverses both.
function reverseDoorDirection(side: MapSide): void {
  if ((side.flags & SD_PRIM_ANIM) === 0) side.flags ^= SD_PRIM_FORV | SD_SEC_FORV;
  else side.flags ^= SD_SEC_FORV;
}

// Runs the A_OPEN_CLOSE toggle unconditionally on the side at (sector,
// direction), plus its mirrored opposite side if SD_APPLY_2ND is set (see
// the constant's own comment) — verified against the real sector 14/15
// door, where both sides carry the flag, so opening it from either side
// opens both. Only starts the swing; game/animation.ts's per-tick stepper
// carries it through to completion. Mutates the map's sides in place —
// this port treats a parsed DungeonMap as live session state, not
// immutable data, the same way character stats mutate in place during
// chargen.
//
// Deliberately does NOT check `side.action === A_OPEN_CLOSE` (an earlier
// version of this function did, but that doesn't match the real source —
// do_action's own A_OPEN_CLOSE case, and its SD_APPLY_2ND mirror call,
// never consult the side's own `action` field at all; they just run
// unconditionally on whichever side they're pointed at. This function is
// itself only ever *invoked* when the caller has already decided to run
// A_OPEN_CLOSE — dungeon.ts's touchFrontWall does that decision-making now,
// for two independent reasons (SD_AUTOANIM's direct call and a side whose
// own `action` field happens to equal A_OPEN_CLOSE), so the redundant
// internal gate would incorrectly block the first of those.
export function flagMapOf(map: DungeonMap): Uint8Array {
  if (!map.flagMap || map.flagMap.length !== map.sides.length) map.flagMap = Uint8Array.from(map.sides, (side) => side.flags & 0xff);
  return map.flagMap;
}

export function actnFlags(side: MapSide, flags: number): number {
  return side.flags ^ ((flags >> 24) & 0x1f);
}

export function toggleDoor(map: DungeonMap, sector: number, direction: number, flags = 0): void {
  const side = sideAt(map, sector, direction);
  if (!side) return;

  reverseDoorDirection(side);
  flagMapOf(map)[sector * 4 + direction] = actnFlags(side, flags) & 0xff;

  if (side.flags & SD_APPLY_2ND) {
    const mirrorSector = map.sectors[sector]?.stepNext[direction];
    if (mirrorSector !== undefined) {
      const mirrorDirection = (direction + 2) & 3;
      const mirrorSide = sideAt(map, mirrorSector, mirrorDirection);
      if (mirrorSide) {
        reverseDoorDirection(mirrorSide);
        flagMapOf(map)[mirrorSector * 4 + mirrorDirection] = actnFlags(mirrorSide, flags) & 0xff;
      }
    }
  }
}

export interface MapSector {
  floor: number;
  ceil: number;
  sectorType: number;
  flags?: number;
  x?: number;
  y?: number;
  layer?: number;
  mapFlags?: number;
  sectorTag?: number;
  action?: number;
  sideTag?: number;
  stepNext: readonly [number, number, number, number];
  // A_MAPINFO's per-sector MC_SHADING bit — see the constant's own comment.
  // Selects palette_shadow's fade-to-black variant for this sector's walls
  // instead of the map's default fade-to-DungeonMap.fadeColor variant.
  shaded: boolean;
}

export interface MapNiche {
  sector: number;
  dir: number;
  xpos: number;
  ypos: number;
  xs: number;
  ys: number;
  items: number[];
}

export const TVYKLENEK_SIZE = 32;

export function parseNiches(view: DataView): MapNiche[] {
  const out: MapNiche[] = [];
  for (let o = 0; o + TVYKLENEK_SIZE <= view.byteLength; o += TVYKLENEK_SIZE) {
    const items: number[] = [];
    for (let i = 0; i < 9; i++) {
      const it = view.getInt16(o + 12 + i * 2, true);
      if (!it) break;
      items.push(it);
    }
    out.push({ sector: view.getInt16(o, true), dir: view.getInt16(o + 2, true), xpos: view.getInt16(o + 4, true), ypos: view.getInt16(o + 6, true), xs: view.getInt16(o + 8, true), ys: view.getInt16(o + 10, true), items });
  }
  return out;
}

export interface DungeonMap {
  mapName: string;
  startSector: number;
  startDirection: number;
  // A_MAPGLOB's fade_r/g/b — the per-map ambient/fog color every wall/door/
  // arch texture's distance shading fades toward (see dungeon-view.ts's
  // depth-shade overlay). Real, per-map-authored art direction: outdoor
  // maps fade to a sky haze, underwater maps to deep blue, dungeons to
  // black — verified across all 22 shipped maps' real A_MAPGLOB data.
  fadeColor: { r: number; g: number; b: number };
  sectors: readonly MapSector[];
  // sides[sector * 4 + direction]; direction order matches step_next: 0=N,1=E,2=S,3=W.
  sides: readonly MapSide[];
  mainTextures: readonly string[];
  leftTextures: readonly string[];
  rightTextures: readonly string[];
  ceilTextures: readonly string[];
  floorTextures: readonly string[];
  // OBL_NUM/OBL2_NUM banks (A_STRARC/A_STRARC2) — a side's decorative arch
  // overlay, drawn before its main wall texture when SD_LEFT_ARC/
  // SD_RIGHT_ARC is set (see dungeon.ts's archTextureIndex). Same
  // NUL-separated-filename-list format as every other texture bank above,
  // just gated by different flags/indices at render time.
  archLeftTextures: readonly string[];
  archRightTextures: readonly string[];
  // A_MAPITEM: floor item piles, keyed by sector*4+direction (same indexing
  // as `sides`) — see placedItemsAt(), dungeon.ts's ViewCell.floorItems, and
  // game/builder.c's draw_placed_items_normal. Mutable (not Readonly) like
  // `sides`/`sectors` — this port treats a parsed DungeonMap as live session
  // state; game/inv.c's pop_item/push_item (floor pickup, see
  // popFloorItemGroup/pushFloorItemGroup) really do rewrite this at runtime.
  placedItems: Map<number, number[]>;
  niches?: MapNiche[];
  flagMap?: Uint8Array;
  automapped?: Uint8Array;
  mobPlacements?: Uint8Array;
  mobTemplates?: Uint8Array;
  mobSounds?: string[];
  mobSoundsFirst?: boolean;
  macroBlock?: Uint8Array;
  mapEffector?: number;
  autofadefc?: number;
  // A_MAPMACR's MA_LOADL/MC_PASSFAIL instructions only (this port doesn't
  // interpret the general ~40-opcode macro VM — see mapTransitionAt() and
  // dungeon.ts's pendingTransition()), keyed by sector*4+direction.
  mapTransitions: ReadonlyMap<number, MapTransition>;
  // A_MAPMACR's MA_TEXTL/MC_PASSSUC instructions only (level flavor text
  // shown after successfully walking through a side) — see
  // textTriggerAt()/dungeon.ts's passageTextTrigger().
  textTriggers: ReadonlyMap<number, number>;
  // A_MAPMACR's MA_TEXTL/MC_TOUCHSUC instructions (level flavor text shown
  // after touching/clicking a wall, game/realgame.c's a_touch()) — see
  // touchTextTriggerAt()/dungeon.ts's touchFrontWall(). MA_TEXTG (glob=1,
  // the *global* `texty[]` table rather than this map's own level_texts)
  // hasn't turned up in any currently-loadable map — unsupported.
  touchTextTriggers: ReadonlyMap<number, number>;
}

export interface MapTransition {
  mapName: string;
  startSector: number;
  startDirection: number;
}

function readCString(bytes: Uint8Array, start: number, end: number): string {
  let i = start;
  while (i < end && bytes[i] !== 0) i++;
  return new TextDecoder('ascii').decode(bytes.subarray(start, i));
}

function readKamenickyString(bytes: Uint8Array, start: number, end: number): string {
  let i = start;
  while (i < end && bytes[i] !== 0) i++;
  return kamenickyToUnicode(bytes.subarray(start, i));
}

function readNulSeparatedList(bytes: Uint8Array): string[] {
  const names: string[] = [];
  let start = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0) {
      if (i > start) names.push(readCString(bytes, start, i));
      start = i + 1;
    }
  }
  return names;
}

function readSoundList(bytes: Uint8Array): string[] {
  const names: string[] = [];
  let start = 0;
  while (start < bytes.length) {
    let end = start;
    while (end < bytes.length && bytes[end] !== 0) end++;
    names.push(readCString(bytes, start, end));
    start = end + 1;
  }
  return names;
}

function parseSectors(bytes: Uint8Array, view: DataView): MapSector[] {
  const count = Math.floor(bytes.length / TSECTOR_SIZE);
  const sectors: MapSector[] = [];
  for (let i = 0; i < count; i++) {
    const o = i * TSECTOR_SIZE;
    sectors.push({
      floor: bytes[o] ?? 0,
      ceil: bytes[o + 1] ?? 0,
      sectorType: bytes[o + 3] ?? 0,
      flags: bytes[o + 2] ?? 0,
      sectorTag: view.getUint16(o + 14, true),
      action: bytes[o + 4] ?? 0,
      sideTag: bytes[o + 5] ?? 0,
      x: 0,
      y: 0,
      stepNext: [
        view.getUint16(o + 6, true),
        view.getUint16(o + 8, true),
        view.getUint16(o + 10, true),
        view.getUint16(o + 12, true),
      ],
      // Filled in by parseMapFile once A_MAPINFO (a separate, order-
      // independent block) has also been read — see the merge step there.
      shaded: false,
    });
  }
  return sectors;
}

// A_MAPINFO: one TMAP_EDIT_INFO (4 LE int16s: x,y,layer,flags) per sector,
// same order/count as A_SECTOR_MAP. Only `flags`' MC_SHADING bit matters
// here — x/y/layer are level-editor-only data with no rendering effect.
function parseSectorShading(bytes: Uint8Array, view: DataView): boolean[] {
  const count = Math.floor(bytes.length / MAP_EDIT_INFO_SIZE);
  const shaded: boolean[] = [];
  for (let i = 0; i < count; i++) {
    const flags = view.getInt16(i * MAP_EDIT_INFO_SIZE + 6, true);
    shaded.push((flags & MC_SHADING) !== 0);
  }
  return shaded;
}

interface SectorCoords {
  x: number;
  y: number;
  layer: number;
  mapFlags: number;
}

function parseSectorCoords(bytes: Uint8Array, view: DataView): SectorCoords[] {
  const count = Math.floor(bytes.length / MAP_EDIT_INFO_SIZE);
  const coords: SectorCoords[] = [];
  for (let i = 0; i < count; i++) {
    const o = i * MAP_EDIT_INFO_SIZE;
    coords.push({ x: view.getInt16(o, true), y: view.getInt16(o + 2, true), layer: view.getInt16(o + 4, true), mapFlags: view.getUint16(o + 6, true) });
  }
  return coords;
}

// A_MAPITEM (game/inv.c: load_item_map): repeating {int32 combinedIdx
// (=sector*4+direction); int16 itemNumber...; int16 0 terminator}. Item
// numbers are signed, 1-based into ITEMS.DAT's item list; negative entries
// are inert placeholders that draw_placed_items_normal's `if (*c>0)` never
// draws, but they still occupy a pile slot — kept as-is (not filtered) so
// each real item keeps the slot index its on-floor jitter offset depends on.
function parsePlacedItems(bytes: Uint8Array, view: DataView): Map<number, number[]> {
  const piles = new Map<number, number[]>();
  let pos = 0;
  while (pos < bytes.length) {
    const combined = view.getInt32(pos, true);
    pos += 4;
    const items: number[] = [];
    for (;;) {
      const value = view.getInt16(pos, true);
      pos += 2;
      if (value === 0) break;
      items.push(value);
    }
    piles.set(combined, items);
  }
  return piles;
}

// A_MAPMACR (game/macros.c: load_macros): repeating {int32 combinedIdx
// (=sector*4+direction, 0 terminates the block); repeating {int32
// instrSize; instrSize bytes of instruction data}, terminated by int32 0}.
// Each instruction's own byte 0 is its opcode (game/macros.c's `action:6`
// bitfield, matching the small MA_* range 0..39) — the file format is
// self-describing (length-prefixed), so instructions this port doesn't
// interpret can simply be skipped by their declared size without knowing
// their payload struct at all. Only three opcodes are extracted (MA_LOADL/
// MC_PASSFAIL map transitions, MA_TEXTL/MC_PASSSUC and MA_TEXTL/
// MC_TOUCHSUC level-text triggers); every other opcode (dialogue, item
// creation, conditional jumps, ~35 more — game/macros.c's call_macro
// switch) is real map-scripting data this port doesn't run yet (that's the
// general macro VM, EXECUTION-PLAN.md's A2b, a separate multi-session
// effort).
function parseMapMacros(
  bytes: Uint8Array,
  view: DataView,
): { transitions: Map<number, MapTransition>; textTriggers: Map<number, number>; touchTextTriggers: Map<number, number> } {
  const transitions = new Map<number, MapTransition>();
  const textTriggers = new Map<number, number>();
  const touchTextTriggers = new Map<number, number>();
  let pos = 0;
  while (pos < bytes.length) {
    const combined = view.getInt32(pos, true);
    pos += 4;
    if (combined === 0) break;
    for (;;) {
      const len = view.getInt32(pos, true);
      pos += 4;
      if (len === 0) break;
      const action = bytes[pos]! & 0x3f;
      const flags = view.getUint16(pos + 1, true);
      if (action === MA_LOADL && (flags & MC_PASSFAIL) !== 0) {
        const startSector = view.getInt16(pos + 3, true);
        const startDirection = bytes[pos + 5]!;
        const mapName = readCString(bytes, pos + 6, pos + len).toUpperCase();
        transitions.set(combined, { mapName, startSector, startDirection });
      } else if (action === MA_TEXTL && (flags & (MC_PASSSUC | MC_TOUCHSUC)) !== 0) {
        // TMA_TEXT: 4-byte header (action,flags,eflags,pflags) + int32
        // textindex — verified against real bytes (len=8 for every
        // instance found), not assumed from the struct's own comments. A
        // single instruction's flags could in principle set both bits at
        // once (fire on either trigger) — checked independently, not as an
        // if/else, so it lands in both maps when that happens.
        const textIndex = view.getInt32(pos + 4, true);
        if (flags & MC_PASSSUC) textTriggers.set(combined, textIndex);
        if (flags & MC_TOUCHSUC) touchTextTriggers.set(combined, textIndex);
      }
      pos += len;
    }
  }
  return { transitions, textTriggers, touchTextTriggers };
}

function parseSides(bytes: Uint8Array, view: DataView): MapSide[] {
  const count = Math.floor(bytes.length / TSTENA_SIZE);
  const sides: MapSide[] = [];
  for (let i = 0; i < count; i++) {
    const o = i * TSTENA_SIZE;
    sides.push({
      prim: bytes[o] ?? 0,
      sec: bytes[o + 1] ?? 0,
      oblouk: bytes[o + 2] ?? 0,
      sideTag: bytes[o + 3] ?? 0,
      sectorTag: view.getUint16(o + 4, true),
      xsec: view.getInt8(o + 6),
      ysec: view.getInt8(o + 7),
      flags: view.getUint32(o + 8, true),
      primAnim: bytes[o + 12] ?? 0,
      secAnim: bytes[o + 13] ?? 0,
      action: bytes[o + 15] ?? 0,
      lclip: bytes[o + 14] ?? 0,
    });
  }
  return sides;
}

function parseMapGlobal(bytes: Uint8Array): { mapName: string; startSector: number; startDirection: number; fadeColor: { r: number; g: number; b: number }; mapEffector: number; autofadefc: number } {
  // load_map zero-fills MAPGLOBAL then memcpy's min(size, sizeof) — some map
  // files' payload is a byte short of the full 105-byte struct, so every read
  // here must tolerate a truncated buffer the same way.
  const padded = new Uint8Array(MAPGLOBAL_SIZE);
  padded.set(bytes.subarray(0, Math.min(bytes.length, MAPGLOBAL_SIZE)));
  const paddedView = new DataView(padded.buffer);
  // MAPGLOBAL layout: back_fnames[4][13]=52B, fade_r/g/b=3*4B (@52,56,60),
  // start_sector (@64), direction (@68), mapname[30] (@72..101).
  return {
    startSector: paddedView.getInt32(64, true),
    startDirection: paddedView.getInt32(68, true),
    mapName: readKamenickyString(padded, 72, 102),
    mapEffector: padded[102] ?? 0,
    autofadefc: padded[104] ?? 0,
    fadeColor: {
      r: paddedView.getInt32(52, true),
      g: paddedView.getInt32(56, true),
      b: paddedView.getInt32(60, true),
    },
  };
}

export function parseMapFile(buffer: ArrayBuffer): DungeonMap {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const tagBytes = new TextEncoder().encode(BLOCK_TAG);

  let pos = 0;
  let sectors: MapSector[] = [];
  let sectorShading: boolean[] = [];
  let sectorCoords: SectorCoords[] = [];
  let sides: MapSide[] = [];
  let mapName = '';
  let startSector = 0;
  let startDirection = 0;
  let fadeColor = { r: 0, g: 0, b: 0 };
  let mainTextures: string[] = [];
  let leftTextures: string[] = [];
  let rightTextures: string[] = [];
  let ceilTextures: string[] = [];
  let floorTextures: string[] = [];
  let archLeftTextures: string[] = [];
  let archRightTextures: string[] = [];
  let placedItems = new Map<number, number[]>();
  let niches: MapNiche[] = [];
  let mapTransitions = new Map<number, MapTransition>();
  let textTriggers = new Map<number, number>();
  let touchTextTriggers = new Map<number, number>();
  let mobPlacements: Uint8Array | undefined;
  let mobTemplates: Uint8Array | undefined;
  let mobSounds: string[] | undefined;
  let mobSoundsFirst = false;
  let macroBlock: Uint8Array | undefined;
  let mapEffector = 0;
  let autofadefc = 0;

  for (;;) {
    if (pos + TAG_LENGTH + 12 > bytes.length) break;
    for (let i = 0; i < TAG_LENGTH; i++) {
      if (bytes[pos + i] !== tagBytes[i]) {
        throw new Error(`.MAP: expected block tag "<BLOCK>" at offset ${pos}`);
      }
    }
    const blockType = view.getInt32(pos + TAG_LENGTH, true);
    const payloadSize = view.getInt32(pos + TAG_LENGTH + 4, true);
    const payloadStart = pos + TAG_LENGTH + 12;
    if (blockType === BLOCK_MAP_END) break;
    const payload = bytes.subarray(payloadStart, payloadStart + payloadSize);
    const payloadView = new DataView(buffer, payloadStart, payloadSize);

    switch (blockType) {
      case BLOCK_SECTOR_MAP:
        sectors = parseSectors(payload, payloadView);
        break;
      case BLOCK_MAP_INFO:
        sectorShading = parseSectorShading(payload, payloadView);
        sectorCoords = parseSectorCoords(payload, payloadView);
        break;
      case BLOCK_SIDE_MAP:
        sides = parseSides(payload, payloadView);
        break;
      case BLOCK_MAP_GLOB: {
        const glob = parseMapGlobal(payload);
        mapName = glob.mapName;
        startSector = glob.startSector;
        startDirection = glob.startDirection;
        fadeColor = glob.fadeColor;
        mapEffector = glob.mapEffector;
        autofadefc = glob.autofadefc;
        break;
      }
      case BLOCK_STR_MAIN:
        mainTextures = readNulSeparatedList(payload);
        break;
      case BLOCK_STR_LEFT:
        leftTextures = readNulSeparatedList(payload);
        break;
      case BLOCK_STR_RIGHT:
        rightTextures = readNulSeparatedList(payload);
        break;
      case BLOCK_STR_CEIL:
        ceilTextures = readNulSeparatedList(payload);
        break;
      case BLOCK_STR_FLOOR:
        floorTextures = readNulSeparatedList(payload);
        break;
      case BLOCK_STR_ARC:
        archLeftTextures = readNulSeparatedList(payload);
        break;
      case BLOCK_STR_ARC2:
        archRightTextures = readNulSeparatedList(payload);
        break;
      case BLOCK_MAP_ITEM:
        placedItems = parsePlacedItems(payload, payloadView);
        break;
      case BLOCK_MAP_MACR: {
        const macros = parseMapMacros(payload, payloadView);
        mapTransitions = macros.transitions;
        textTriggers = macros.textTriggers;
        touchTextTriggers = macros.touchTextTriggers;
        macroBlock = payload.slice();
        break;
      }
      case BLOCK_MAP_MOBS:
        mobPlacements = payload.slice();
        break;
      case BLOCK_MOBS:
        mobTemplates = payload.slice();
        break;
      case BLOCK_MOBSND:
        mobSounds = readSoundList(payload);
        mobSoundsFirst = !mobPlacements;
        break;
      case BLOCK_MAP_VYK:
        niches = parseNiches(payloadView);
        break;
      default:
        break;
    }

    pos = payloadStart + payloadSize;
  }

  // A_MAPINFO can appear before or after A_SECTOR_MAP in the block stream —
  // merge the two by index only once both are fully read, rather than
  // assuming an ordering.
  if (sectorShading.length > 0) {
    sectors = sectors.map((sector, i) => ({ ...sector, shaded: sectorShading[i] ?? false }));
  }
  if (sectorCoords.length > 0) {
    sectors = sectors.map((sector, i) => ({ ...sector, ...(sectorCoords[i] ?? { x: 0, y: 0, layer: 0, mapFlags: 0 }) }));
  }

  return {
    mapName,
    startSector,
    startDirection,
    fadeColor,
    sectors,
    sides,
    mainTextures,
    leftTextures,
    rightTextures,
    ceilTextures,
    floorTextures,
    archLeftTextures,
    archRightTextures,
    placedItems,
    niches,
    flagMap: Uint8Array.from(sides, (side) => side.flags & 0xff),
    ...(mobPlacements ? { mobPlacements } : {}),
    ...(mobTemplates ? { mobTemplates } : {}),
    ...(mobSounds ? { mobSounds, mobSoundsFirst } : {}),
    ...(macroBlock ? { macroBlock } : {}),
    mapEffector,
    autofadefc,
    mapTransitions,
    textTriggers,
    touchTextTriggers,
  };
}

export function sideAt(map: DungeonMap, sector: number, direction: number): MapSide | undefined {
  return map.sides[sector * 4 + direction];
}

export function placedItemsAt(map: DungeonMap, sector: number, direction: number): readonly number[] {
  return map.placedItems.get(sector * 4 + direction) ?? [];
}

// game/inv.c's pop_item(): finds the LAST (topmost) real item in the pile
// — find_item scans the whole array keeping the last match, matching
// real per-pile authoring where later entries render on top — then pops
// it plus every following negative "contained" entry (count_items_inside:
// a floor-authoring convention for a container's contents, not a rendering
// flag — see draw_placed_items_normal's own note on why negatives never
// draw). Splices the rest of the pile back together exactly like the
// source's own memcpy-before + memcpy-after reconstruction, so remaining
// items' jitter offsets (their slot index) shift the same way the real
// engine's do. Returns the popped group (signed, contained items still
// negative — only put_item_to_inv's abs() flattens them, not pop itself),
// or undefined if the pile has no real (positive) item to pick up.
export function popFloorItemGroup(map: DungeonMap, sector: number, direction: number): number[] | undefined {
  const key = sector * 4 + direction;
  const pile = map.placedItems.get(key);
  if (!pile) return undefined;
  let lastPositive = -1;
  for (let i = 0; i < pile.length; i++) if (pile[i]! > 0) lastPositive = i;
  if (lastPositive === -1) return undefined;
  let end = lastPositive + 1;
  while (end < pile.length && pile[end]! < 0) end++;

  const popped = pile.slice(lastPositive, end);
  const remainder = [...pile.slice(0, lastPositive), ...pile.slice(end)];
  if (remainder.length > 0) map.placedItems.set(key, remainder);
  else map.placedItems.delete(key);
  return popped;
}

// game/inv.c's push_item(): appends onto the end of whatever's already on
// that side's pile (or creates one). Used both for "put the held item(s)
// back" and, in the real source, a couple of special-sector redirects
// (S_DIRA pits, teleport sectors) this port doesn't model yet.
export function pushFloorItemGroup(map: DungeonMap, sector: number, direction: number, items: readonly number[]): void {
  if (items.length === 0) return;
  const key = sector * 4 + direction;
  const existing = map.placedItems.get(key) ?? [];
  map.placedItems.set(key, [...existing, ...items]);
}

export function textTriggerAt(map: DungeonMap, sector: number, direction: number): number | undefined {
  return map.textTriggers.get(sector * 4 + direction);
}

export function touchTextTriggerAt(map: DungeonMap, sector: number, direction: number): number | undefined {
  return map.touchTextTriggers.get(sector * 4 + direction);
}

export function mapTransitionAt(map: DungeonMap, sector: number, direction: number): MapTransition | undefined {
  return map.mapTransitions.get(sector * 4 + direction);
}

export function sanitizeMap(map: DungeonMap): void {
  const mapsize = map.sectors.length;
  for (let i = 1; i < mapsize; i++) {
    const sctr = map.sectors[i]!;
    if (sctr.stepNext.some((nx) => nx > mapsize)) {
      const [a, b, c, d] = sctr.stepNext.map((nx) => (nx > mapsize ? i : nx));
      sctr.stepNext = [a!, b!, c!, d!];
    }
    if (sctr.floor > map.floorTextures.length) sctr.floor = 0;
    if (sctr.ceil > map.ceilTextures.length) sctr.ceil = 0;
  }
  const maxSide = Math.min(map.mainTextures.length, map.leftTextures.length, map.rightTextures.length);
  const maxObl = Math.min(map.archLeftTextures.length, map.archRightTextures.length);
  for (let i = 1, cnt = mapsize * 4; i < cnt && i < map.sides.length; i++) {
    const s = map.sides[i]!;
    if (s.prim > maxSide) s.prim = 0;
    if (s.sec > maxSide) s.sec = 0;
    if ((s.oblouk & 0x0f) > maxObl) s.oblouk &= ~0x0f;
    if (s.prim + (s.primAnim & 0xf) > maxSide) s.primAnim = (maxSide - (s.primAnim & 0xf)) & 0xff;
    if (s.sec + (s.secAnim & 0xf) > maxSide) s.secAnim = (maxSide - (s.secAnim & 0xf)) & 0xff;
  }
}
