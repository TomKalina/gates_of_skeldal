import { describe, expect, it } from 'vitest';
import { SD_PLAY_IMPS, SD_PRIM_VIS, SD_TRANSPARENT, type DungeonMap, type MapSector, type MapSide } from '../formats/map-file';
import { createFighter, type Fighter } from './fighters';
import { VLS } from './inventory';
import {
  addSpell,
  askWho,
  calculatePhaseDoor,
  cast,
  createMagicState,
  getRuneEnable,
  getSpellColor,
  getSpellInfo,
  isDemon,
  kouzlaAnm,
  kouzlaKola,
  loadSpells,
  mobCast,
  removeAllMobSpells,
  S,
  saveSpells,
  SP,
  SPL_DEMON,
  thingCast,
  unaffect,
  type FlySpec,
  type Magic,
  type MagicHost,
} from './magic';
import { createMob, type Mob } from './mobs';
import type { Character } from './party';
import type { SpellDef } from './spells';

const WALL = SD_PLAY_IMPS | 0x4 | SD_PRIM_VIS;

function side(flags: number): MapSide {
  return { prim: 0, sec: 0, oblouk: 0, sectorTag: 0, sideTag: 0, flags, primAnim: 0, secAnim: 0, action: 0, lclip: 0 };
}

function corridor(): DungeonMap {
  const sectors: MapSector[] = [{ floor: 0, ceil: 0, sectorType: 0, stepNext: [0, 0, 0, 0], shaded: false }];
  const sides: MapSide[] = [side(0), side(0), side(0), side(0)];
  for (let i = 1; i <= 5; i++) {
    sectors.push({ floor: 0, ceil: 0, sectorType: 1, stepNext: [i < 5 ? i + 1 : 0, 0, i > 1 ? i - 1 : 0, 0], shaded: false, x: 5, y: 20 - i, layer: 0, mapFlags: 1 });
    sides.push(side(i < 5 ? SD_TRANSPARENT : WALL), side(WALL), side(i > 1 ? SD_TRANSPARENT : WALL), side(WALL));
  }
  return { mapName: 'T', startSector: 1, startDirection: 0, sectors, sides, mainTextures: [], leftTextures: [], rightTextures: [], ceilTextures: [], floorTextures: [], archLeftTextures: [], archRightTextures: [], fadeColor: { r: 0, g: 0, b: 0 }, placedItems: new Map(), mapTransitions: new Map(), textTriggers: new Map(), touchTextTriggers: new Map() };
}

function hero(name: string, vls: Partial<Record<number, number>> = {}): Character {
  const stareVls = new Array<number>(24).fill(0);
  Object.assign(stareVls, { 0: 20, 1: 40, 2: 30, 3: 20, 4: 40, 5: 40, 6: 100, 7: 1, 8: 2, 9: 5, 10: 10 }, vls);
  return { name, portraitIndex: 0, female: false, stats: { strength: 20, magic: 40, speed: 30, dexterity: 20, maxHp: 40, maxMana: 100, stamina: 40, hpRegen: 0, mpRegen: 0, staminaRegen: 0 }, level: 1, exp: 0, bonusPoints: 0, wearing: new Array<number>(9).fill(0), rings: [0, 0, 0, 0], arrows: 0, invSize: 6, inv: new Array<number>(30).fill(0), stareVls };
}

function skret(fields: Partial<Mob> = {}): Mob {
  const vlastnosti = new Array<number>(24).fill(0);
  Object.assign(vlastnosti, { 0: 10, 2: 15, 4: 50, 7: 1, 8: 2, 9: 3, 10: 6 });
  return createMob({ name: 'Skret', sector: 2, dir: 2, cisloVzoru: 0, locx: 128, locy: 128, headx: 128, heady: 128, speed: 8, lives: 50, vlastnosti, animCounts: [6, 6, 6, 6, 4, 3], hitPos: 2, dohled: 5, dosah: 1, stayStrategy: 0x3, experience: 50, bonus: 100, vlajky: 0x80, inv: new Array<number>(16).fill(0), ...fields });
}

class Code {
  bytes: number[] = [];
  op(o: number, w?: number): this {
    this.bytes.push(o);
    if (w !== undefined) this.bytes.push(w & 0xff, (w >> 8) & 0xff);
    return this;
  }
  str(o: number, s: string): this {
    this.bytes.push(o, ...Array.from(s, (ch) => ch.charCodeAt(0)), 0);
    return this;
  }
  end(): this {
    this.bytes.push(0xff);
    return this;
  }
}

function def(num: number, fields: Partial<SpellDef>): SpellDef {
  return { num, um: 0, mge: 0, pc: 0, owner: 0, accnum: 0, start: 0, cil: 0, povaha: 0, traceon: 0, bkdm: 0, wait: 0, delay: 0, spellname: `S${num}`, teleportTarget: 0, ...fields };
}

interface World {
  g: Magic;
  party: Fighter[];
  mobs: Mob[];
  mobMap: Uint8Array;
  log: string[];
  flies: FlySpec[];
  hits: [Mob, number][];
}

function world(programs: [Partial<SpellDef>, Code][], rnd: (n: number) => number = () => 0): World {
  const header = Math.max(programs.length, 1) * 56;
  const code: number[] = new Array<number>(header).fill(0);
  const spells = programs.map(([fields, prog], i) => {
    const start = code.length;
    code.push(...prog.bytes);
    return def(i, { ...fields, start: fields.start ?? start });
  });
  const map = corridor();
  const party = [hero('A'), hero('B')].map((c, i) => createFighter({ ...c, sektor: 1, direction: 0 }, i, []));
  const mobs = [skret()];
  const mobMap = new Uint8Array(map.sectors.length);
  mobMap[2] = 1;
  const log: string[] = [];
  const flies: FlySpec[] = [];
  const hits: [Mob, number][] = [];
  const host: MagicHost = {
    spells,
    code: Uint8Array.from(code),
    items: () => [],
    map: () => map,
    rnd,
    party: () => party,
    viewSector: () => 1,
    viewDir: () => 0,
    battle: () => false,
    setBattle: () => log.push('battle'),
    mobs: () => mobs,
    mobMap: () => mobMap,
    automapped: () => Uint8Array.from(map.sectors, (s) => ((s.mapFlags ?? 0) & 1 ? 1 : 0)),
    texty: (n) => `t${n} %s`,
    text: (s) => log.push(`text:${s}`),
    globEvent: () => true,
    globEvents: () => true,
    playerHit: (f, dmg) => {
      f.lives = Math.max(0, f.lives - dmg);
      return f.lives === 0;
    },
    playerCheckDeath: () => undefined,
    mobHit: (m, dmg) => {
      hits.push([m, dmg]);
      m.lives -= dmg;
    },
    checkNewLevel: () => undefined,
    anim: (n) => log.push(`anim:${n}`),
    sound: (n) => log.push(`sound:${n}`),
    spectxtr: (sector, kind) => log.push(`spec:${kind}:${sector}`),
    sampleAt: (n, sector) => log.push(`sample:${n}:${sector}`),
    pushItem: (sector, dir, items) => log.push(`push:${sector}:${dir}:${items.join(',')}`),
    throwFly: (f) => flies.push(f),
    teleportParty: (sector, dir) => log.push(`teleport:${sector}:${dir}`),
    loadLevel: (name) => log.push(`load:${name}`),
    chveni: (n) => log.push(`chveni:${n}`),
    spellIcon: (mask) => log.push(`icon:${mask}`),
    refreshMobMap: () => {
      mobMap.fill(0);
      mobs.forEach((m, i) => {
        if (m.vlajky & 0x80) {
          m.next = mobMap[m.sector]!;
          mobMap[m.sector] = i + 1;
        }
      });
    },
    mobCheckNextSector: () => 0,
    tracePath: () => 0,
    lastReachable: () => 5,
    demon: () => ({ ...hero('Demon', { 4: 200, 5: 90, 6: 50 }) }),
  };
  return { g: { state: createMagicState(), host }, party, mobs, mobMap, log, flies, hits };
}

describe('call_spell interpreter', () => {
  it('plays anim and sound, waits frames, then throws the projectile', () => {
    const w = world([[{ mge: 15, um: 15, traceon: 1 }, new Code().op(S.zivel, 0).str(S.animace, 'FIREBALL.MGF').op(S.wait, 2).str(S.zvuk, 'FIREBAL0.WAV').op(S.wait, 1).op(S.throwItem, 58).end()]]);
    const slot = addSpell(w.g, 0, 1, 0, false);
    expect(slot).toBe(499);
    expect(w.log).toEqual(['anim:FIREBALL.MGF']);
    expect(kouzlaAnm(w.g)).toBe(true);
    kouzlaAnm(w.g);
    expect(w.log).toEqual(['anim:FIREBALL.MGF', 'sound:FIREBAL0.WAV']);
    kouzlaAnm(w.g);
    expect(w.flies).toHaveLength(1);
    expect(w.flies[0]).toMatchObject({ item: 59, sector: 1, smer: 0, owner: 1, xpos: -63, zpos: 80, speed: 32, flags: 3 });
    expect(w.g.state.table[499]).toBeNull();
  });

  it('suppresses anim and sound for noanim and monster casts', () => {
    const w = world([[{}, new Code().str(S.animace, 'X.MGF').str(S.zvuk, 'X.WAV').end()]]);
    addSpell(w.g, 0, 1, 0, true);
    addSpell(w.g, 0, 1, -1, false);
    expect(w.log).toEqual([]);
  });

  it('heals with negative normal damage, clamped to max hit', () => {
    const w = world([[{ cil: 1 }, new Code().op(S.hpnormMax, -15).op(S.hpnormMin, -15).end()]]);
    w.party[1]!.lives = 10;
    addSpell(w.g, 0, 2, 0, false);
    expect(w.party[1]!.lives).toBe(25);
    w.party[1]!.lives = 35;
    addSpell(w.g, 0, 2, 0, false);
    expect(w.party[1]!.lives).toBe(40);
  });

  it('raises a stat for the duration and restores it at the end', () => {
    const w = world([[{ cil: 1, accnum: 3 }, new Code().op(S.vlastnost, VLS.POHYB).op(S.vlsKolik, 15).op(S.trvani, 2).end()]]);
    const f = w.party[0]!;
    addSpell(w.g, 0, 1, 0, false);
    expect(f.vlastnosti[VLS.POHYB]).toBe(45);
    expect(f.spell).toBe(true);
    kouzlaKola(w.g);
    expect(f.vlastnosti[VLS.POHYB]).toBe(45);
    kouzlaKola(w.g);
    expect(f.vlastnosti[VLS.POHYB]).toBe(30);
    expect(f.spell).toBe(false);
  });

  it('applies percentage stat changes', () => {
    const w = world([[{ cil: 3 }, new Code().op(S.vlastnost, VLS.OBRAN_H).op(S.pvls, -50).op(S.trvani, 1).end()]]);
    w.mobs[0]!.vlastnosti[VLS.OBRAN_H] = 10;
    addSpell(w.g, 0, -1, 0, false);
    expect(w.mobs[0]!.vlastnosti[VLS.OBRAN_H]).toBe(5);
    kouzlaKola(w.g);
    expect(w.mobs[0]!.vlastnosti[VLS.OBRAN_H]).toBe(10);
  });

  it('accumulates by accnum and refuses to restack negative accnum spells', () => {
    const prog = () => new Code().op(S.vlastnost, VLS.POHYB).op(S.vlsKolik, 10).op(S.trvani, 5).end();
    const w = world([
      [{ accnum: 3 }, prog()],
      [{ accnum: -15 }, prog()],
    ]);
    const a = addSpell(w.g, 0, 1, 0, false);
    const b = addSpell(w.g, 0, 1, 0, false);
    expect(b).toBe(a);
    expect(w.party[0]!.vlastnosti[VLS.POHYB]).toBe(40);
    expect(addSpell(w.g, 1, 1, 0, false)).toBeGreaterThanOrEqual(0);
    expect(addSpell(w.g, 1, 1, 0, false)).toBe(-1);
  });

  it('rolls resistance for povaha spells against the element', () => {
    const w = world([[{ povaha: 1 }, new Code().op(S.zivel, 1).op(S.hpzivlMin, 10).op(S.hpzivlMax, 10).end()]], () => 60);
    w.mobs[0]!.vlastnosti[VLS.VODA] = 50;
    addSpell(w.g, 0, -1, 0, false);
    expect(w.hits).toEqual([[w.mobs[0], 5]]);
  });

  it('sets and resets spell flags; invisibility survives the spell end', () => {
    const w = world([[{}, new Code().op(S.set, 0x1).op(S.set, 0x100).op(S.trvani, 1).end()]]);
    const f = w.party[0]!;
    addSpell(w.g, 0, 1, 0, false);
    expect(f.vlastnosti[VLS.KOUZLA]).toBe(0x101);
    kouzlaKola(w.g);
    expect(f.vlastnosti[VLS.KOUZLA]).toBe(0x1);
  });

  it('handles mana, stamina and mana steal', () => {
    const w = world([[{}, new Code().op(S.mana, 30).op(S.kondice, 999).op(S.manaSteal, 10).end()]]);
    const f = w.party[0]!;
    f.mana = 90;
    f.kondice = 1;
    addSpell(w.g, 0, 1, 0, false);
    expect(f.mana).toBe(110);
    expect(f.kondice).toBe(40);
  });

  it('creates items in front of the target and teleports with special', () => {
    const w = world([[{}, new Code().op(S.createItem, 44).op(S.special, SP.CHVENI).op(S.special, SP.DEFAULT_EFFEKT).end()]]);
    addSpell(w.g, 0, 2, 1, false);
    expect(w.log).toEqual(['push:1:0:45', 'chveni:100', 'icon:2']);
  });

  it('keeps global flags while any spell holds them', () => {
    const w = world([
      [{ accnum: 1 }, new Code().op(S.special, SP.TRUE_SEEING).op(S.trvani, 1).end()],
      [{ accnum: 2 }, new Code().op(S.special, SP.TRUE_SEEING).op(S.trvani, 3).end()],
    ]);
    addSpell(w.g, 0, 1, 0, false);
    addSpell(w.g, 1, 1, 0, false);
    kouzlaKola(w.g);
    expect(w.g.state.trueSeeing).toBe(true);
    kouzlaKola(w.g);
    kouzlaKola(w.g);
    expect(w.g.state.trueSeeing).toBe(false);
  });

  it('stops on an unknown opcode with the original error text', () => {
    const w = world([[{}, new Code().op(200)]]);
    addSpell(w.g, 0, 1, 0, false);
    expect(w.log[0]).toContain('neznamou instrukci 200 (C8)');
  });

  it('transforms into a demon and back when the spell ends', () => {
    const w = world([[{}, new Code().op(S.special, SP.DEMON1).op(S.trvani, 1).end()]]);
    const f = w.party[0]!;
    f.lives = 7;
    addSpell(w.g, 0, 1, 0, false);
    expect(f.character.name).toBe('Demon');
    expect(isDemon(f)).toBe(true);
    expect(f.lives).toBe(200);
    kouzlaKola(w.g);
    expect(f.character.name).toBe('A');
    expect(f.lives).toBe(7);
    expect(f.stareVls[VLS.KOUZLA]! & SPL_DEMON).toBe(0);
  });

  it('removes all monster spells and dispels party spells', () => {
    const prog = () => new Code().op(S.vlastnost, VLS.POHYB).op(S.vlsKolik, 5).op(S.trvani, 50).end();
    const w = world([[{}, prog()]]);
    addSpell(w.g, 0, -1, 0, false);
    addSpell(w.g, 0, 1, 0, false);
    removeAllMobSpells(w.g);
    expect(w.g.state.table.filter(Boolean)).toHaveLength(1);
    unaffect(w.g);
    expect(w.g.state.table.filter(Boolean)).toHaveLength(0);
    expect(w.party[0]!.vlastnosti[VLS.POHYB]).toBe(30);
  });
});

describe('cast', () => {
  it('spends mana and gains experience for a caster spell', () => {
    const w = world([[{ mge: 20, um: 10, cil: 0 }, new Code().op(S.mana, 0).end()]]);
    const f = w.party[0]!;
    cast(w.g, 0, f, 0, false);
    expect(f.mana).toBe(80);
    expect(f.exp).toBe(20);
    expect(f.manaBattery).toBe(32767);
  });

  it('casts on a chosen target encoded above bit 9', () => {
    const w = world([[{ mge: 5, cil: 1 }, new Code().op(S.hpnormMin, -5).op(S.hpnormMax, -5).end()]]);
    w.party[1]!.lives = 1;
    cast(w.g, (2 << 9) | 0, w.party[0]!, 0, false);
    expect(w.party[1]!.lives).toBe(6);
  });

  it('refuses without mana and fizzles or backfires when underskilled', () => {
    const w = world([
      [{ mge: 50, um: 60, bkdm: 1 }, new Code().end()],
      [{ cil: 0 }, new Code().op(S.hpnormMin, 3).op(S.hpnormMax, 3).end()],
    ], (n) => Math.min(63, n - 1));
    const f = w.party[0]!;
    f.mana = 10;
    cast(w.g, 0, f, 0, false);
    expect(f.mana).toBe(10);
    f.mana = 100;
    cast(w.g, 0, f, 0, false);
    expect(f.mana).toBe(50);
    expect(f.lives).toBe(37);
  });

  it('casts area spells on the sector in front and skips mana when nobody is hit', () => {
    const w = world([[{ mge: 10, cil: 3 }, new Code().op(S.hpnormMin, 4).op(S.hpnormMax, 4).end()]]);
    const f = w.party[0]!;
    cast(w.g, 0, f, 0, false);
    expect(w.hits).toEqual([[w.mobs[0], 4]]);
    expect(f.mana).toBe(90);
    w.mobMap[2] = 0;
    cast(w.g, 0, f, 0, false);
    expect(f.mana).toBe(90);
  });

  it('lets monsters and items cast', () => {
    const w = world([[{ cil: 3 }, new Code().op(S.hpnormMin, 2).op(S.hpnormMax, 2).end()]]);
    w.mobs[0]!.sector = 2;
    w.mobs[0]!.dir = 2;
    mobCast(w.g, 0, w.mobs[0]!, 0);
    expect(w.party.map((f) => f.lives)).toEqual([38, 38]);
    thingCast(w.g, 0, 0, 1, null, true);
    expect(w.hits).toEqual([[w.mobs[0], 2]]);
  });
});

describe('rune helpers', () => {
  it('colors powers by mana and skill', () => {
    const w = world([
      [{ mge: 10, um: 30 }, new Code().end()],
      [{ mge: 10, um: 70 }, new Code().end()],
      [{ mge: 500, um: 1 }, new Code().end()],
      [{ start: 0 }, new Code()],
    ]);
    const f = w.party[0]!;
    const spells = w.g.host.spells;
    expect([0, 1, 2, 3].map((n) => getSpellColor(spells, f, n))).toEqual([0, 2, 1, 1]);
    expect(getRuneEnable(spells, f, 0)).toBe(true);
    expect(getRuneEnable(spells, f, 2)).toBe(false);
    expect(getSpellInfo(spells, 0, (n) => (n === 47 ? 'Umeni' : 'Mana'))).toBe('Umeni 30, Mana 10');
  });

  it('asks for a target by spell target type', () => {
    const spells = [0, 1, 2, 3, 4, 5].map((cil) => def(cil, { cil, start: 1 }));
    expect(spells.map((_, i) => askWho(spells, i))).toEqual([1, 2, 0, 0, 3, 4]);
  });
});

describe('phase door and persistence', () => {
  it('picks the nearest automapped sector of the jump target', () => {
    const w = world([], () => 0);
    expect(calculatePhaseDoor(w.g, 1, 0, 40)).toBe(2);
  });

  it('saves and loads active spells with their stat deltas', () => {
    const w = world([[{ accnum: 1 }, new Code().op(S.vlastnost, VLS.SILA).op(S.vlsKolik, 5).op(S.special, SP.SCORE).op(S.trvani, 9).end()]]);
    addSpell(w.g, 0, 1, 0, false);
    const saved = JSON.parse(JSON.stringify(saveSpells(w.g.state))) as ReturnType<typeof saveSpells>;
    const st = createMagicState();
    loadSpells(st, saved);
    expect(st.table[0]?.delay).toBe(9);
    expect(st.vls[0]?.[VLS.SILA]).toBe(-5);
    expect(st.showLives).toBe(true);
    expect(st.trueSeeing).toBe(false);
  });
});

describe('spell_vzplanuti timers', () => {
  it('adds one TM_VZPLANUTI timer per direction to the host timer list', () => {
    const w = world([[{ cil: 1 }, new Code().op(S.special, SP.VZPLANUTI3).end()]]);
    const timers: [number, number, () => void][] = [];
    w.g.host.addTimer = (delay, maxcall, proc) => timers.push([delay, maxcall, proc]);
    addSpell(w.g, 0, 1, 0, false);
    expect(timers.map(([d, m]) => [d, m])).toEqual([[25, 4], [25, 4], [25, 4], [25, 4]]);
    expect(w.g.state.timers).toEqual([]);
    const before = w.log.filter((l) => l.startsWith('spec:arma')).length;
    timers[0]![2]();
    expect(w.log.filter((l) => l.startsWith('spec:arma')).length).toBeGreaterThan(before);
  });
});
