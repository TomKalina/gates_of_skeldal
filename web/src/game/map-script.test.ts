import { describe, expect, it } from 'vitest';
import { SD_PLAY_IMPS, SD_PRIM_FORV, SD_PRIM_VIS, SD_SEC_VIS, type DungeonMap, type MapSector, type MapSide } from '../formats/map-file';
import { computeAttributeRanges } from './attribute-wheel';
import { createFighter, type Fighter } from './fighters';
import { parseItem } from './items';
import { loadMacros, MA, MC, type MacroLoadLevel, type MacroSound } from './macros';
import {
  A_CLOSE_TELEPORT,
  A_CODELOCK_LOG,
  A_DISPLAY_TEXT,
  A_OPEN_CLOSE,
  A_OPEN_TELEPORT,
  aPass,
  bagScoop,
  mapIdentifyLines,
  aTouch,
  buildPlayerMap,
  doItemsSpecs,
  MAGLOB_ONTIMER1,
  ME_PVODA,
  specialItems,
  timerEvents,
  callMacro,
  cancelAction,
  checkPlayersPlace,
  checkPostavyTeleport,
  postavyTeleportEffect,
  createItemMoney,
  createMapScript,
  delayAction,
  destroyItems,
  doAction,
  doDelayActions,
  ITF_DUPLIC,
  ITF_FREE,
  postavyPropadnout,
  pushItem,
  recheckButton,
  S_ACID,
  S_DIRA,
  S_NORMAL,
  S_TELEPORT,
  S_TLAC_OFF,
  S_TLAC_ON,
  S_VODA,
  SD_SEND_ACTION,
  swapSectors,
  type MapScript,
  type MapScriptHost,
} from './map-script';
import { createCharacter } from './party';
import { ItemType, type ItemDef } from './items';

function u32(v: number): number[] {
  return [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff];
}
function i16(v: number): number[] {
  return [v & 0xff, (v >> 8) & 0xff];
}
function gen(action: number, flags: number, cancel = false, once = false): number[] {
  return [action | (cancel ? 0x40 : 0) | (once ? 0x80 : 0), flags & 0xff, (flags >> 8) & 0xff];
}
function textl(flags: number, idx: number): number[] {
  return [...gen(MA.TEXTL, flags), 0, ...u32(idx)];
}
function senda(flags: number, sector: number, side: number, action: number, delay: number, changeBits = 0): number[] {
  return [...gen(MA.SENDA, flags), changeBits, ...i16(sector), ...i16(side), ...i16(action), delay];
}
function twop(action: number, flags: number, p1: number, p2: number): number[] {
  return [...gen(action, flags), ...i16(p1), ...i16(p2)];
}
function codelock(flags: number, znak: number, code: string, codenum: number): number[] {
  const str = [...code].map((c) => c.charCodeAt(0));
  while (str.length < 8) str.push(0);
  return [...gen(MA.CLOCK, flags), znak, ...str, codenum];
}
function macroFile(records: [number, number[][]][]): Uint8Array {
  const out: number[] = [];
  for (const [side, items] of records) {
    out.push(...u32(side));
    for (const it of items) out.push(...u32(it.length), ...it);
    out.push(...u32(0));
  }
  out.push(...u32(0));
  return new Uint8Array(out);
}

function side(flags = 0, extra: Partial<MapSide> = {}): MapSide {
  return { prim: 0, sec: 0, oblouk: 0, sectorTag: 0, sideTag: 0, flags, primAnim: 0, secAnim: 0, action: 0, ...extra };
}

function corridor(count: number): DungeonMap {
  const sectors: MapSector[] = [];
  const sides: MapSide[] = [];
  for (let i = 0; i < count; i++) {
    sectors.push({ floor: 1, ceil: 1, sectorType: i === 0 ? 0 : S_NORMAL, flags: 0, action: 0, sideTag: 0, sectorTag: 0, stepNext: [0, i + 1 < count ? i + 1 : 0, 0, i > 1 ? i - 1 : 0], shaded: false });
    sides.push(side(SD_PLAY_IMPS | SD_PRIM_VIS), side(i + 1 < count ? 0 : SD_PLAY_IMPS), side(SD_PLAY_IMPS | SD_PRIM_VIS), side(i > 1 ? 0 : SD_PLAY_IMPS));
  }
  return {
    mapName: 'Test',
    startSector: 1,
    startDirection: 1,
    sectors,
    sides,
    mainTextures: [],
    leftTextures: [],
    rightTextures: [],
    ceilTextures: [],
    floorTextures: [],
    archLeftTextures: [],
    archRightTextures: [],
    fadeColor: { r: 0, g: 0, b: 0 },
    placedItems: new Map(),
    mapTransitions: new Map(),
    textTriggers: new Map(),
    touchTextTriggers: new Map(),
  };
}

interface TestHost extends MapScriptHost {
  texts: string[];
  sounds: string[];
  levels: MacroLoadLevel[];
  fighters: Fighter[];
  pos: { sector: number; dir: number };
  held: number[] | null;
}

function testHost(members = 2): TestHost {
  const ranges = computeAttributeRanges(0, 0);
  const fighters = Array.from({ length: members }, (_, i) => createFighter({ ...createCharacter(`P${i}`, i, ranges, () => 0.5), sektor: 1, direction: 1 }, i, []));
  const host: TestHost = {
    texts: [],
    sounds: [],
    levels: [],
    fighters,
    pos: { sector: 1, dir: 1 },
    held: null,
    view: () => ({ ...host.pos }),
    setView: (sector, dir) => {
      host.pos = { sector, dir };
    },
    battle: () => false,
    selectPlayer: () => -1,
    withParty: (fn) => fn(host.fighters),
    text: (m) => host.texts.push(m),
    sound: (p: MacroSound) => host.sounds.push(p.filename),
    sample: (name) => host.sounds.push(name),
    picked: () => host.held,
    setPicked: (items) => {
      host.held = items;
    },
    placePicked: () => {
      host.held = null;
    },
    loadLevel: (l) => host.levels.push(l),
    endGame: () => undefined,
    fireball: () => undefined,
    spin: () => undefined,
    boat: () => undefined,
  };
  return host;
}

function place(host: TestHost, sector: number, dir: number): void {
  host.pos = { sector, dir };
  for (const f of host.fighters) {
    f.sektor = sector;
    f.direction = dir;
  }
}

function script(map: DungeonMap, records: [number, number[][]][] = [], host = testHost(), items: ItemDef[] = []): MapScript & { host: TestHost } {
  const s = createMapScript(map, loadMacros(macroFile(records)), host, {
    levelTexts: new Map([
      [1, 'one'],
      [2, 'two'],
      [3, 'three'],
    ]),
    systemTexts: new Map([[154, 'fail %s'], [156, 'pick %s'], [158, 'broke %s']]),
    items,
    rnd: () => 0,
  });
  return s as MapScript & { host: TestHost };
}

function keyItem(keynum: number): ItemDef {
  return { keynum, flags: 0, druh: 0, cena: 0 } as unknown as ItemDef;
}

describe('doAction', () => {
  it('toggles a door, fires MC_INCOMING and MC_SUCC_DONE and records the action', () => {
    const map = corridor(4);
    const s = script(map, [[2 * 4 + 1, [twop(MA.IFACT, MC.INCOMING, A_OPEN_CLOSE + 1, 2), textl(MC.INCOMING, 1), textl(MC.SUCC_DONE, 2), textl(MC.INCOMING, 3)]]]);
    doAction(s, A_OPEN_CLOSE, 2, 1, 0, 0);
    expect(map.sides[9]!.flags & SD_PRIM_FORV).toBe(SD_PRIM_FORV);
    expect(s.lastSendAction).toBe(A_OPEN_CLOSE);
    expect(s.host.texts).toEqual(['three', 'two']);
  });

  it('nosend skips the macros', () => {
    const map = corridor(4);
    const s = script(map, [[9, [textl(MC.INCOMING, 1)]]]);
    doAction(s, A_OPEN_CLOSE, 2, 1, 0, 1);
    expect(s.host.texts).toEqual([]);
  });

  it('A_DISPLAY_TEXT shows the level text named by the sector', () => {
    const s = script(corridor(4));
    doAction(s, A_DISPLAY_TEXT, 3, 0, 0, 0);
    expect(s.host.texts).toEqual(['three']);
  });

  it('opens and closes teleports', () => {
    const map = corridor(4);
    const s = script(map);
    doAction(s, A_OPEN_TELEPORT, 2, 0, 0, 0);
    expect(map.sectors[2]!.sectorType).toBe(S_TELEPORT);
    expect(map.sides.slice(8, 12).every((sd) => sd.flags & SD_SEC_VIS)).toBe(true);
    doAction(s, A_CLOSE_TELEPORT, 2, 0, 0, 0);
    expect(map.sectors[2]!.sectorType).toBe(S_NORMAL);
    expect(map.sides.slice(8, 12).some((sd) => sd.flags & SD_SEC_VIS)).toBe(false);
  });

  it('forwards SD_SEND_ACTION to the tagged side', () => {
    const map = corridor(4);
    Object.assign(map.sides[9]!, side(SD_SEND_ACTION, { action: A_DISPLAY_TEXT, sectorTag: 1, sideTag: 0 }));
    const s = script(map);
    doAction(s, 0, 2, 1, 0, 0);
    expect(s.host.texts).toEqual(['one']);
  });

  it('A_CODELOCK_LOG fires the sector action once all four primaries are visible', () => {
    const map = corridor(4);
    const sec = map.sectors[2]!;
    sec.action = A_DISPLAY_TEXT;
    sec.sectorTag = 2;
    map.sides[9]!.flags &= ~SD_PRIM_VIS;
    map.sides[11]!.flags |= SD_PRIM_VIS;
    const s = script(map);
    doAction(s, A_CODELOCK_LOG, 2, 1, 0, 0);
    expect(s.host.texts).toEqual(['two']);
  });
});

describe('delayed actions', () => {
  it('runs after the delay counts down and can be cancelled', () => {
    const map = corridor(4);
    const s = script(map);
    delayAction(s, A_DISPLAY_TEXT, 1, 0, 0, 0, 2);
    delayAction(s, A_DISPLAY_TEXT, 2, 0, 0, 0, 1);
    delayAction(s, A_DISPLAY_TEXT, 3, 1, 0, 0, 1);
    cancelAction(s, 3, 1);
    doDelayActions(s);
    expect(s.host.texts).toEqual(['two']);
    doDelayActions(s);
    expect(s.host.texts).toEqual(['two', 'one']);
    expect(s.dActions).toBeNull();
  });

  it('ignores sector 0 side 0', () => {
    const s = script(corridor(2));
    delayAction(s, A_DISPLAY_TEXT, 0, 0, 0, 0, 3);
    expect(s.dActions).toBeNull();
  });

  it('MA_SENDA queues with its delay and change bits', () => {
    const map = corridor(4);
    const s = script(map, [[5, [senda(MC.TOUCHSUC, 2, 1, A_OPEN_CLOSE, 2, 0x1f)]]]);
    callMacro(s, 5, MC.TOUCHSUC);
    expect(s.dActions).toMatchObject({ action: A_OPEN_CLOSE, sector: 2, side: 1, delay: 2, flags: 0x1f00 });
  });
});

describe('macros', () => {
  it('MA_CLOCK cancels until the code matches the last keys', () => {
    const map = corridor(3);
    const records: [number, number[][]][] = [
      [4, [codelock(MC.TOUCHSUC, 0x31, '12', 0), textl(MC.TOUCHSUC, 1)]],
      [8, [codelock(MC.TOUCHSUC, 0x32, '12', 0), textl(MC.TOUCHSUC, 2)]],
    ];
    const s = script(map, records);
    callMacro(s, 4, MC.TOUCHSUC);
    expect(s.host.texts).toEqual([]);
    callMacro(s, 8, MC.TOUCHSUC);
    expect(s.host.texts).toEqual(['two']);
  });

  it('MA_LOCK reports lock info without an item, fails a wrong key, passes the right one', () => {
    const map = corridor(3);
    const records: [number, number[][]][] = [[4, [twop(MA.LOCK, MC.TOUCHSUC, 7, 0), textl(MC.LOCKINFO, 1), textl(MC.TOUCHFAIL, 2), textl(MC.TOUCHSUC, 3)]]];
    const s = script(map, records, testHost(), [keyItem(7), keyItem(8)]);
    callMacro(s, 4, MC.TOUCHSUC);
    expect(s.host.texts).toEqual(['one']);
    s.host.held = [2];
    callMacro(s, 4, MC.TOUCHSUC);
    expect(s.host.texts).toEqual(['one', 'two']);
    s.host.held = [1];
    callMacro(s, 4, MC.TOUCHSUC);
    expect(s.host.texts).toEqual(['one', 'two', 'three']);
  });

  it('MA_LOCK lockpicking breaks the pick on a zero roll', () => {
    const map = corridor(3);
    const s = script(map, [[4, [twop(MA.LOCK, MC.TOUCHSUC, 7, 100), textl(MC.TOUCHSUC, 3)]]], testHost(), [keyItem(-1)]);
    s.host.held = [1];
    callMacro(s, 4, MC.TOUCHSUC);
    expect(s.host.texts).toEqual(['broke P0']);
    expect(s.host.held).toBeNull();
  });

  it('MA_ISFLG and MA_CHFLG use the global flag store', () => {
    const s = script(corridor(3), [[4, [twop(MA.ISFLG, MC.TOUCHSUC, 6, 2), twop(MA.CHFLG, MC.TOUCHSUC, 5, 1), textl(MC.TOUCHSUC, 1)]]]);
    callMacro(s, 4, MC.TOUCHSUC);
    expect(s.globals.flags[0]! & 0x20).toBe(0x20);
    expect(s.host.texts).toEqual(['one']);
    s.host.texts.length = 0;
    callMacro(s, 4, MC.TOUCHSUC);
    expect(s.host.texts).toEqual(['one']);
  });

  it('MA_SHRMA runs another side record with the same trigger', () => {
    const s = script(corridor(3), [
      [4, [twop(MA.SHRMA, MC.TOUCHSUC, 2, 0)]],
      [8, [textl(MC.TOUCHSUC, 2)]],
    ]);
    callMacro(s, 4, MC.TOUCHSUC);
    expect(s.host.texts).toEqual(['two']);
  });

  it('MA_LOADL asks the host to change the map', () => {
    const name = [...'skreti.map'].map((c) => c.charCodeAt(0));
    const s = script(corridor(3), [[4, [[...gen(MA.LOADL, MC.PASSFAIL), 0x35, 0x00, 0x01, ...name, 0, 0, 0]]]]);
    callMacro(s, 4, MC.PASSFAIL);
    expect(s.pendingLevel).toEqual({ startPos: 0x35, dir: 1, name: 'skreti.map' });
  });

  it('MA_MOVEG moves the triggered group', () => {
    const s = script(corridor(5), [[5, [twop(MA.MOVEG, MC.PASSSUC, 4, 3)]]]);
    callMacro(s, 5, MC.PASSSUC);
    expect(s.host.pos).toEqual({ sector: 4, dir: 3 });
  });

  it('MA_WOUND mode 0 hits one triggered member for minor..major', () => {
    const s = script(corridor(3), [[5, [[...gen(MA.WOUND, MC.PASSSUC), 0, ...i16(4), ...i16(9)]]]]);
    const before = s.host.fighters[0]!.lives;
    callMacro(s, 5, MC.PASSSUC);
    expect(s.host.fighters[0]!.lives).toBe(before - 4);
  });

  it('MA_HAVIT checks only triggered members', () => {
    const host = testHost();
    host.fighters[1]!.character = { ...host.fighters[1]!.character, inv: [9, ...host.fighters[1]!.character.inv.slice(1)] };
    const s = script(corridor(4), [[12, [twop(MA.HAVIT, MC.INCOMING, 9, 2), textl(MC.INCOMING, 1), textl(MC.INCOMING, 2)]]], host);
    callMacro(s, 12, MC.INCOMING);
    expect(s.host.texts).toEqual(['one', 'two']);
    s.host.texts.length = 0;
    place(s.host, 3, 0);
    callMacro(s, 12, MC.INCOMING);
    expect(s.host.texts).toEqual(['two']);
  });

  it('MA_DROPI drops the item on the macro side', () => {
    const map = corridor(3);
    const s = script(map, [[9, [[...gen(MA.DROPI, MC.TOUCHSUC), ...i16(4)]]]]);
    callMacro(s, 9, MC.TOUCHSUC);
    expect(map.placedItems.get(9)).toEqual([5]);
  });
});

describe('sectors', () => {
  it('pushItem drops into a pit target and destroys items in water', () => {
    const map = corridor(4);
    map.sectors[2]!.sectorType = S_DIRA;
    map.sectors[2]!.sectorTag = 3;
    map.sectors[1]!.sectorType = S_VODA;
    const s = script(map);
    pushItem(s, 2, 1, [5]);
    expect(map.placedItems.get(13)).toEqual([5]);
    pushItem(s, 1, 0, [6]);
    expect(map.placedItems.has(4)).toBe(false);
  });

  it('pressure plates switch with items and fire their action', () => {
    const map = corridor(4);
    const plate = map.sectors[3]!;
    plate.sectorType = S_TLAC_OFF;
    plate.flags = 1;
    plate.action = A_DISPLAY_TEXT;
    plate.sectorTag = 2;
    const s = script(map);
    pushItem(s, 3, 0, [5]);
    expect(plate.sectorType).toBe(S_TLAC_ON);
    expect(plate.floor).toBe(3);
    expect(s.host.texts).toEqual(['two']);
    map.placedItems.clear();
    recheckButton(s, 3, false);
    expect(plate.sectorType).toBe(S_TLAC_OFF);
    expect(plate.floor).toBe(1);
  });

  it('teleports move the party to the sector tag and side tag', () => {
    const map = corridor(5);
    map.sectors[2]!.sectorType = S_TELEPORT;
    map.sectors[2]!.sectorTag = 4;
    map.sectors[2]!.sideTag = 3;
    const s = script(map);
    place(s.host, 2, 1);
    checkPostavyTeleport(s);
    expect(s.host.pos).toEqual({ sector: 4, dir: 3 });
  });

  it('a running teleport effect blocks the next one like the zavora in postavy_teleport_effect', () => {
    const map = corridor(5);
    const s = script(map);
    const calls: boolean[] = [];
    let busy = false;
    s.host.teleportEffect = (effect) => {
      calls.push(effect);
      return !busy;
    };
    postavyTeleportEffect(s, 4, 2, 3, true);
    expect(s.host.pos).toEqual({ sector: 4, dir: 2 });
    busy = true;
    postavyTeleportEffect(s, 3, 1, 3, false);
    expect(s.host.pos).toEqual({ sector: 4, dir: 2 });
    expect(calls).toEqual([true, false]);
  });

  it('pits drop the party to the sector tag with damage', () => {
    const map = corridor(5);
    map.sectors[2]!.sectorType = S_DIRA;
    map.sectors[2]!.sectorTag = 4;
    const s = script(map);
    place(s.host, 2, 1);
    const before = s.host.fighters.map((f) => f.lives);
    expect(postavyPropadnout(s, 2)).toBe(4);
    expect(s.host.pos.sector).toBe(4);
    s.host.fighters.forEach((f, i) => expect(f.lives).toBe(before[i]! - Math.trunc(f.vlastnosti[4]! / 3)));
  });

  it('acid takes 3 lives per check', () => {
    const map = corridor(3);
    map.sectors[1]!.sectorType = S_ACID;
    const s = script(map);
    const before = s.host.fighters[0]!.lives;
    checkPlayersPlace(s, 0);
    expect(s.host.fighters[0]!.lives).toBe(before - 3);
  });

  it('water drains stamina, 2 per tick and 20 per step', () => {
    const map = corridor(3);
    map.sectors[1]!.sectorType = S_VODA;
    const s = script(map);
    const before = s.host.fighters[0]!.kondice;
    checkPlayersPlace(s, 0);
    checkPlayersPlace(s, 1);
    expect(s.host.fighters[0]!.kondice).toBe(Math.max(0, before - 22));
  });

  it('swapSectors exchanges sectors and sides', () => {
    const map = corridor(4);
    map.sides[8]!.prim = 7;
    map.sectors[2]!.floor = 9;
    const s = script(map);
    swapSectors(s, 2, 3);
    expect(map.sides[12]!.prim).toBe(7);
    expect(map.sectors[3]!.floor).toBe(9);
    expect(map.sectors[2]!.floor).toBe(1);
  });
});

describe('a_touch and a_pass', () => {
  it('a_touch sends the side action to its tag and fires MC_TOUCHSUC', () => {
    const map = corridor(4);
    Object.assign(map.sides[5]!, side(0, { action: A_DISPLAY_TEXT, sectorTag: 2, sideTag: 0 }));
    const s = script(map, [[5, [textl(MC.TOUCHSUC, 1)]]]);
    aTouch(s, 1, 1);
    expect(s.host.texts).toEqual(['two', 'one']);
  });

  it('a_pass only fires pass-action sides', () => {
    const map = corridor(4);
    Object.assign(map.sides[5]!, side(0x40, { action: A_DISPLAY_TEXT, sectorTag: 3, sideTag: 0 }));
    const s = script(map);
    aPass(s, 1, 1);
    expect(s.host.texts).toEqual(['three']);
  });
});

describe('dynamic items', () => {
  it('createItemMoney duplicates the closest money item and destroyItems frees it', () => {
    const items = [{ druh: ItemType.PENIZE, cena: 10, flags: 0 }, { druh: ItemType.PENIZE, cena: 100, flags: 0 }] as unknown as ItemDef[];
    const id = createItemMoney(items, 90);
    expect(id).toBe(3);
    expect(items[2]).toMatchObject({ cena: 90, flags: ITF_DUPLIC });
    destroyItems(items, [id]);
    expect(items[2]!.flags & ITF_FREE).toBe(ITF_FREE);
    expect(createItemMoney(items, 5)).toBe(3);
  });
});

describe('TimerEvents', () => {
  it('fires the first due timer once and clears it', () => {
    const map = corridor(3);
    const s = script(map, [[2 * 4 + 1, [textl(MC.INCOMING, 1)]]]);
    s.globals.events[MAGLOB_ONTIMER1] = { sector: 2, side: 1, cancel: 1, param: 10 };
    expect(timerEvents(s, 1, 1, 9)).toBe(true);
    expect(s.host.texts).toEqual([]);
    expect(timerEvents(s, 1, 1, 10)).toBe(false);
    expect(s.host.texts).toEqual(['one']);
    expect(s.globals.events[MAGLOB_ONTIMER1].param).toBe(0);
    expect(timerEvents(s, 1, 1, 11)).toBe(true);
  });
});

describe('underwater safe places', () => {
  const water = { druh: ItemType.SPECIALNI, userValue: 1, flags: 0, cena: 0 } as unknown as ItemDef;
  const flute = { druh: ItemType.SPECIALNI, userValue: 2, flags: 0, cena: 0 } as unknown as ItemDef;

  it('finds the water breathing item and the flute', () => {
    expect(specialItems([keyItem(1), water, flute])).toEqual({ waterBreath: 1, flute: 2 });
    expect(specialItems([keyItem(1)])).toEqual({ waterBreath: -1, flute: -1 });
  });

  it('spares the party from drowning while someone carries the item', () => {
    const map = { ...corridor(3), mapEffector: ME_PVODA };
    const host = testHost(1);
    const s = createMapScript(map, loadMacros(macroFile([])), host, { items: [keyItem(1), water], waterBreath: 1 });
    const k = host.fighters[0]!.kondice;
    buildPlayerMap(s);
    checkPlayersPlace(s, 0);
    expect(host.fighters[0]!.kondice).toBe(k - 2);
    host.fighters[0]!.character = { ...host.fighters[0]!.character, inv: [2, ...host.fighters[0]!.character.inv.slice(1)] };
    buildPlayerMap(s);
    expect(s.safePlace).toBe(true);
    checkPlayersPlace(s, 0);
    expect(host.fighters[0]!.kondice).toBe(k - 2);
  });

  it('treats an empty slot as the item when the game has none (water_breath = -1)', () => {
    const map = { ...corridor(3), mapEffector: ME_PVODA };
    const host = testHost(1);
    const s = createMapScript(map, loadMacros(macroFile([])), host, { items: [keyItem(1)] });
    buildPlayerMap(s);
    expect(s.safePlace).toBe(true);
  });
});

describe('do_items_specs', () => {
  const item = (druh: number, extra: Partial<ItemDef> = {}) => ({ druh, flags: 0, cena: 0, userValue: 0, popis: '', ...extra }) as unknown as ItemDef;

  it('turns money into party gold and destroys it', () => {
    const items = [item(ItemType.PENIZE, { cena: 25, flags: ITF_DUPLIC })];
    const s = script(corridor(3), [], testHost(), items);
    s.host.held = [1];
    doItemsSpecs(s);
    expect(s.globals.money).toBe(25);
    expect(s.host.held).toBeNull();
    expect(items[0]!.flags & ITF_FREE).toBe(ITF_FREE);
  });

  it('learns a rune bit and crumbles dust with texty[134]', () => {
    const items = [item(ItemType.RUNA, { userValue: 23 }), item(ItemType.PRACH)];
    const s = createMapScript(corridor(3), loadMacros(macroFile([])), testHost(), { items, systemTexts: new Map([[134, 'prach']]) });
    const host = s.host as TestHost;
    host.held = [1];
    doItemsSpecs(s);
    expect(s.globals.runes[2]).toBe(8);
    host.held = [2];
    doItemsSpecs(s);
    expect(host.texts).toEqual(['prach']);
    expect(host.held).toBeNull();
  });

  it('keeps ordinary items on the cursor', () => {
    const s = script(corridor(3), [], testHost(), [item(ItemType.UTOC)]);
    s.host.held = [1];
    doItemsSpecs(s);
    expect(s.host.held).toEqual([1]);
  });
});

describe('mapIdentifyLines', () => {
  it('formats the item description lines of map_identify', () => {
    const it0 = { ...parseItem(new Uint8Array(512)), jmeno: 'Mec', hmotnost: 2, nosnost: 5 };
    it0.zmeny = new Array<number>(24).fill(0);
    it0.zmeny[0] = 3;
    it0.zmeny[1] = 4;
    it0.zmeny[16] = -1;
    it0.zmeny[20] = 1;
    it0.zmeny[21] = 2;
    it0.zmeny[23] = 0b101;
    const texty = new Map<number, string>([
      [210, 'Jmeno: %s'], [211, 'Vaha %d %s'], [212, 'Nosnost %d'], [213, 'Sila %d-%d'], [229, 'Regen %s'], [233, 'Zivel %s'],
      [234, 'plus'], [235, 'minus'], [236, 'lehke'], [237, 'tezke'], [24, 'Zeme'], [240, 'Kouzlo A'], [242, 'Kouzlo C'],
    ]);
    expect(mapIdentifyLines(it0, (i) => texty.get(i))).toEqual(['Jmeno: Mec', 'Vaha 4 lehke', 'Nosnost 5', 'Sila 3-4', 'Regen minus', 'Zivel 1', 'Zivel Zeme', 'Kouzlo A', 'Kouzlo C']);
  });
});

describe('bagScoop', () => {
  it('fills a held bag from the pile up to its capacity like the EX_BAG_EXTENDED pick', () => {
    const map = corridor(4);
    const items = [{ ...keyItem(0), nosnost: 3 }, keyItem(0), keyItem(0), keyItem(0)];
    const s = script(map, [], testHost(), items);
    map.placedItems.set(2 * 4 + 1, [4, 3, -2, 2]);
    const bag = bagScoop(s, 2, 1, [1, -2]);
    expect(bag).toEqual([1, -2, -2]);
    expect(map.placedItems.get(2 * 4 + 1)).toEqual([4, 3, -2]);
    expect(s.host.held).toBeNull();
  });
});
