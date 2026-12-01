import { describe, expect, it } from 'vitest';
import { SD_PLAY_IMPS, SD_PRIM_VIS, SD_TRANSPARENT, type DungeonMap, type MapSector, type MapSide } from '../formats/map-file';
import { AC, addPcAction, battleTick, beginRound, createBattle, endMoving, hratSouboj, jadroReady, moverStepped, startBattle, type Battle } from './battle';
import { checkNewLevel, createFighter, playerCheckDeath, type Fighter } from './fighters';
import { loadEnemies, mobsHit, MOB_IN_BATTLE, MOB_LIVE, type MobWorld } from './mob-world';
import { createMob, type Mob } from './mobs';
import type { Character } from './party';
import type { ItemDef } from './items';

const WALL = SD_PLAY_IMPS | 0x4 | SD_PRIM_VIS;

function side(flags: number): MapSide {
  return { prim: 0, sec: 0, oblouk: 0, sectorTag: 0, sideTag: 0, flags, primAnim: 0, secAnim: 0, action: 0, lclip: 0 };
}

function corridor(): DungeonMap {
  const sectors: MapSector[] = [{ floor: 0, ceil: 0, sectorType: 0, stepNext: [0, 0, 0, 0], shaded: false }];
  const sides: MapSide[] = [side(0), side(0), side(0), side(0)];
  for (let i = 1; i <= 3; i++) {
    sectors.push({ floor: 0, ceil: 0, sectorType: 1, stepNext: [i < 3 ? i + 1 : 0, 0, i > 1 ? i - 1 : 0, 0], shaded: false, x: 5, y: 20 - i, layer: 0 });
    sides.push(side(i < 3 ? SD_TRANSPARENT : WALL), side(WALL), side(i > 1 ? SD_TRANSPARENT : WALL), side(WALL));
  }
  return { mapName: 'T', startSector: 1, startDirection: 0, sectors, sides, mainTextures: [], leftTextures: [], rightTextures: [], ceilTextures: [], floorTextures: [], archLeftTextures: [], archRightTextures: [], fadeColor: { r: 0, g: 0, b: 0 }, placedItems: new Map(), mapTransitions: new Map(), textTriggers: new Map(), touchTextTriggers: new Map() };
}

function hero(name: string, vls: Partial<Record<number, number>>): Character {
  const stareVls = new Array<number>(24).fill(0);
  Object.assign(stareVls, { 0: 20, 2: 30, 3: 20, 4: 40, 5: 40, 7: 1, 8: 2, 9: 5, 10: 10 }, vls);
  return { name, portraitIndex: 0, female: false, stats: { strength: 20, magic: 0, speed: 30, dexterity: 20, maxHp: 40, maxMana: 0, stamina: 40, hpRegen: 0, mpRegen: 0, staminaRegen: 0 }, level: 1, exp: 0, bonusPoints: 0, wearing: new Array<number>(9).fill(0), rings: [0, 0, 0, 0], arrows: 0, invSize: 6, inv: new Array<number>(30).fill(0), stareVls };
}

function skret(fields: Partial<Mob> = {}): Mob {
  const vlastnosti = new Array<number>(24).fill(0);
  Object.assign(vlastnosti, { 0: 10, 2: 15, 4: 10, 7: 1, 8: 2, 9: 3, 10: 6 });
  return createMob({ name: 'Skret', sector: 0, cisloVzoru: 0, locx: 128, locy: 128, headx: 128, heady: 128, speed: 8, lives: 10, vlastnosti, animCounts: [6, 6, 6, 6, 4, 3], hitPos: 2, dohled: 5, dosah: 1, stayStrategy: 0x3, experience: 50, bonus: 100, inv: [77, ...new Array<number>(15).fill(0)], ...fields });
}

function setup(rnd: (n: number) => number = () => 0, mob: Partial<Mob> = {}): { battle: Battle; world: MobWorld; fighters: Fighter[] } {
  const map = corridor();
  const world = loadEnemies(map, [{ sector: 2, templateNumber: 0, dir: 2 }], [skret(mob)], { sector: 1, direction: 0, members: 2 }, rnd);
  const fighters = [hero('A', {}), hero('B', {})].map((c, i) => createFighter({ ...c, sektor: 1, direction: 0 }, i, []));
  world.combat = { fighters, items: [], selectPlayer: 0, vybranaZbran: -1, log: [] };
  world.battle = true;
  world.mobs[0]!.vlajky |= MOB_IN_BATTLE;
  const battle = createBattle(world);
  startBattle(battle);
  return { battle, world, fighters };
}

function runRound(battle: Battle, limit = 2000): void {
  const round = battle.round;
  for (let i = 0; i < limit && battle.phase !== 'over' && (battle.round === round || battle.phase !== 'programming'); i++) battleTick(battle);
}

describe('zacatek_kola', () => {
  it('gives every living fighter max(1, speed/15) actions and opens programming', () => {
    const { battle, fighters } = setup();
    expect(battle.phase).toBe('programming');
    expect(battle.round).toBe(1);
    expect(fighters.map((f) => f.actions)).toEqual([2, 2]);
  });
});

describe('add_pc_action', () => {
  it('programs actions and moves to the next fighter when out of actions', () => {
    const { battle, fighters } = setup();
    addPcAction(battle, AC.ATTACK);
    addPcAction(battle, AC.ATTACK);
    expect(fighters[0]!.programovano).toBe(2);
    expect(battle.selectPlayer).toBe(1);
    addPcAction(battle, AC.STAND);
    expect(fighters[1]!.actions).toBe(0);
  });

  it('cancels the current fighter back to its action points', () => {
    const { battle, fighters } = setup();
    addPcAction(battle, AC.ATTACK);
    addPcAction(battle, AC.CANCEL);
    expect(fighters[0]!.programovano).toBe(0);
    expect(fighters[0]!.actions).toBe(2);
  });
});

describe('zahajit_kolo', () => {
  it('lets idle fighters stand and builds the shuffled turn order', () => {
    const { battle, fighters } = setup();
    addPcAction(battle, AC.ATTACK);
    beginRound(battle, false);
    expect(battle.phase).toBe('running');
    expect(fighters[1]!.program[0]!.action).toBe(AC.STAND);
    expect(battle.order.slice(-2)).toEqual([-255, 0]);
    expect(battle.order.filter((n) => n > 0)).toHaveLength(1);
    expect(battle.order.filter((n) => n < 0 && n !== -255)).toHaveLength(2);
  });
});

describe('the boat group flee', () => {
  it('turns Run into a group flee on the boat, ignores Move and programs everybody to run', () => {
    const { battle, fighters } = setup();
    battle.lodka = () => true;
    addPcAction(battle, AC.MOVE);
    expect(fighters[0]!.programovano).toBe(0);
    addPcAction(battle, AC.RUN);
    expect(battle.groupFlee).toBe(true);
    expect(fighters[0]!.programovano).toBe(0);
    addPcAction(battle, AC.CANCEL);
    expect(battle.groupFlee).toBe(false);
    addPcAction(battle, AC.RUN);
    beginRound(battle, false);
    expect(fighters.map((f) => [f.programovano, f.program[0]!.action])).toEqual([
      [1, AC.RUN],
      [1, AC.RUN],
    ]);
  });

  it('lets the first runner take the whole sector along like utek_postavy and presun_krok', () => {
    const { battle, fighters } = setup();
    battle.lodka = () => true;
    addPcAction(battle, AC.RUN);
    beginRound(battle, false);
    const kondice = fighters.map((f) => f.kondice);
    battle.order = [-1, -255, 0];
    battle.orderPos = 0;
    for (let i = 0; i < 50 && battle.phase === 'running'; i++) battleTick(battle);
    expect(battle.phase).toBe('moving');
    expect(battle.groupFlee).toBe(false);
    expect(fighters[0]!.actions).toBe(5);
    expect(fighters[1]!.programovano).toBe(0);
    expect(fighters.map((f, i) => kondice[i]! - f.kondice)).toEqual([10, 10]);
    fighters[0]!.sektor = 2;
    moverStepped(battle);
    expect(fighters[1]!.sektor).toBe(2);
    expect(battle.hromadnyUtek).toBe(2);
    endMoving(battle);
    expect(battle.hromadnyUtek).toBe(0);
  });
});

describe('a battle round', () => {
  it('brings the monster to the party and lets it hit someone', () => {
    const { battle, fighters } = setup(() => 0, { vlastnosti: Object.assign(new Array<number>(24).fill(0), { 2: 30, 4: 10, 9: 30, 10: 30 }) });
    for (let r = 0; r < 4 && fighters.every((f) => f.lives === 40); r++) {
      beginRound(battle, false);
      runRound(battle);
    }
    expect(fighters.some((f) => f.lives < 40)).toBe(true);
  });

  it('kills the monster, shares experience and drops its inventory', () => {
    const { battle, world, fighters } = setup((n) => n - 1);
    world.mobs[0]!.sector = 2;
    for (let r = 0; r < 6 && world.mobs[0]!.vlajky & MOB_LIVE; r++) {
      if (world.map.sectors[1]!.stepNext[0] === world.mobs[0]!.sector) {
        addPcAction(battle, AC.ATTACK);
        addPcAction(battle, AC.ATTACK);
      }
      beginRound(battle, false);
      runRound(battle);
      if (battle.phase === 'over') break;
    }
    expect(world.mobs[0]!.vlajky & MOB_LIVE).toBe(0);
    expect(world.mobMap[world.mobs[0]!.sector]).toBe(0);
    expect(fighters.every((f) => f.exp >= 100)).toBe(true);
    expect([...world.map.placedItems.values()].flat()).toContain(77);
    expect(battle.phase).toBe('over');
  });
});

describe('play_weapon_anim', () => {
  it('holds the hit until the weapon animation reaches hitpos', () => {
    const { battle, world, fighters } = setup((n) => n - 1);
    const sword = { druh: 1, umisteni: 8, zmeny: new Array<number>(24).fill(0), weaponAttack: 3, hitpos: 2, magie: 0, typZbrane: 0, flags: 0 } as unknown as ItemDef;
    world.combat = { ...world.combat!, items: [sword] };
    fighters[0]!.character = { ...fighters[0]!.character, wearing: [0, 0, 0, 0, 0, 0, 0, 0, 1] };
    const anims: [number, boolean][] = [];
    let running = true;
    battle.weaponAnim = (anim, mirror) => {
      anims.push([anim, mirror]);
      return true;
    };
    battle.weaponRunning = () => running;
    world.mobs[0]!.sector = 2;
    world.mobMap.fill(0);
    world.mobMap[2] = 1;
    world.mobs[0]!.locx = 128;
    world.mobs[0]!.locy = 128;
    world.mobs[0]!.headx = 128;
    world.mobs[0]!.heady = 128;
    fighters[0]!.program = [{ action: AC.ATTACK, data1: 1, data2: 0 }];
    fighters[0]!.programovano = 1;
    fighters[1]!.programovano = 0;
    battle.order = [-1, 0];
    battle.orderPos = 0;
    battle.phase = 'running';
    const lives = world.mobs[0]!.lives;
    for (let i = 0; i < 20 && !battle.pendingAttack; i++) battleTick(battle);
    expect(anims).toEqual([[3, false]]);
    expect(battle.pendingAttack).not.toBeNull();
    battle.animFrames = 2;
    battleTick(battle);
    expect(battle.pendingAttack).not.toBeNull();
    expect(world.mobs[0]!.lives).toBe(lives);
    battle.animFrames = 3;
    battleTick(battle);
    expect(battle.pendingAttack).toBeNull();
    running = false;
  });
});

describe('levels and death', () => {
  it('raises levels from the level map and adds bonus points', () => {
    const f = createFighter(hero('A', {}), 0, []);
    f.exp = 1000;
    checkNewLevel(f, [], () => 0);
    expect(f.level).toBe(3);
    expect(f.bonus).toBe(10);
  });

  it('keeps a fighter dying until the round ends', () => {
    const f = createFighter(hero('A', {}), 0, []);
    f.lives = 0;
    expect(playerCheckDeath(f, true, false, [])).toBe(false);
    expect(f.dying).toBe(true);
    expect(playerCheckDeath(f, true, true, [])).toBe(true);
    expect(f.groupnum).toBe(0);
  });
});

describe('konec_kola dead stoned members', () => {
  it('drops dead stoned members and packs the rest like the postavy memcpy', async () => {
    const { removeDeadStoned } = await import('./battle');
    const { SPL_STONED } = await import('./fighters');
    const { VLS } = await import('./inventory');
    const mk = (index: number, lives: number, kouzla: number) => ({ index, lives, vlastnosti: Object.assign(new Array<number>(30).fill(0), { [VLS.KOUZLA]: kouzla }) }) as unknown as Fighter;
    const list = [mk(0, 5, 0), mk(1, 0, SPL_STONED), mk(2, 0, 0), mk(3, 3, SPL_STONED)];
    removeDeadStoned(list);
    expect(list.map((f) => [f.index, f.lives])).toEqual([[0, 5], [1, 0], [2, 3]]);
  });
});

describe('utek after battle', () => {
  it('keeps the flee counter on the character like THUMAN.utek', async () => {
    const { fighterToCharacter } = await import('./fighters');
    const f = createFighter(hero('A', {}), 0, []);
    f.utek = 7;
    const c = fighterToCharacter(f);
    expect(c.utek).toBe(7);
    expect(createFighter(c, 0, []).utek).toBe(7);
  });
});

describe('StrachPostavy', () => {
  it('runs a feared member away from the monsters and uses up its program', async () => {
    const { strachPostavy } = await import('./battle');
    const { SPL_FEAR } = await import('./fighters');
    const { VLS } = await import('./inventory');
    const sectors: MapSector[] = [{ floor: 0, ceil: 0, sectorType: 0, stepNext: [0, 0, 0, 0], shaded: false }];
    const sides: MapSide[] = [side(0), side(0), side(0), side(0)];
    const n = 8;
    for (let i = 1; i <= n; i++) {
      sectors.push({ floor: 0, ceil: 0, sectorType: 1, stepNext: [i < n ? i + 1 : 0, 0, i > 1 ? i - 1 : 0, 0], shaded: false, x: 5, y: 20 - i, layer: 0 });
      sides.push(side(i < n ? SD_TRANSPARENT : WALL), side(WALL), side(i > 1 ? SD_TRANSPARENT : WALL), side(WALL));
    }
    const map = { ...corridor(), sectors, sides };
    const world = loadEnemies(map, [{ sector: 1, templateNumber: 0, dir: 0 }], [skret()], { sector: 3, direction: 2, members: 1 }, () => 0);
    const f = createFighter({ ...hero('A', {}), sektor: 3, direction: 2 }, 0, []);
    f.vlastnosti[VLS.KOUZLA] = SPL_FEAR;
    world.combat = { fighters: [f], items: [], selectPlayer: 0, vybranaZbran: -1, log: [] };
    const battle = createBattle(world);
    let built = 0;
    battle.buildPlayerMap = () => built++;
    f.programovano = 2;
    f.cursor = 0;
    const kondice = f.kondice;
    expect(strachPostavy(battle, f)).toBe(true);
    expect(f.sektor).toBe(8);
    expect(f.direction).toBe(0);
    expect(built).toBe(5);
    expect(f.kondice).toBe(kondice - 5);
    expect([f.cursor, f.programovano]).toEqual([1, 1]);
  });

  it('waits 200 ms after each step like sleep_ms', async () => {
    const { fearTick, strachPostavy, FEAR_STEP_MS } = await import('./battle');
    const { SPL_FEAR } = await import('./fighters');
    const { VLS } = await import('./inventory');
    const sectors: MapSector[] = [{ floor: 0, ceil: 0, sectorType: 0, stepNext: [0, 0, 0, 0], shaded: false }];
    const sides: MapSide[] = [side(0), side(0), side(0), side(0)];
    const n = 8;
    for (let i = 1; i <= n; i++) {
      sectors.push({ floor: 0, ceil: 0, sectorType: 1, stepNext: [i < n ? i + 1 : 0, 0, i > 1 ? i - 1 : 0, 0], shaded: false, x: 5, y: 20 - i, layer: 0 });
      sides.push(side(i < n ? SD_TRANSPARENT : WALL), side(WALL), side(i > 1 ? SD_TRANSPARENT : WALL), side(WALL));
    }
    const map = { ...corridor(), sectors, sides };
    const world = loadEnemies(map, [{ sector: 1, templateNumber: 0, dir: 0 }], [skret()], { sector: 3, direction: 2, members: 1 }, () => 0);
    const f = createFighter({ ...hero('A', {}), sektor: 3, direction: 2 }, 0, []);
    f.vlastnosti[VLS.KOUZLA] = SPL_FEAR;
    world.combat = { fighters: [f], items: [], selectPlayer: 0, vybranaZbran: -1, log: [] };
    const battle = createBattle(world);
    let now = 1000;
    battle.clock = () => now;
    f.programovano = 2;
    f.cursor = 0;
    const kondice = f.kondice;
    expect(strachPostavy(battle, f)).toBe(true);
    expect([f.sektor, f.kondice]).toEqual([4, kondice]);
    now += FEAR_STEP_MS - 1;
    expect(fearTick(battle)).toBe(false);
    expect(f.sektor).toBe(4);
    now += 1;
    expect(fearTick(battle)).toBe(false);
    expect([f.sektor, f.kondice]).toEqual([5, kondice - 1]);
    for (let i = 0; i < 3; i++) {
      now += FEAR_STEP_MS;
      fearTick(battle);
    }
    expect(f.sektor).toBe(8);
    now += FEAR_STEP_MS;
    expect(fearTick(battle)).toBe(true);
    expect(f.kondice).toBe(kondice - 5);
    expect([f.cursor, f.programovano, battle.fear]).toEqual([2, 0, null]);
  });
});

describe('mobs_hit', () => {
  it('arms TM_CLEAR_ZASAHY for the hit member with the received damage', () => {
    const { world, fighters } = setup();
    const calls: [number, number, number][] = [];
    world.clearZasahy = (i, dostal, delay) => calls.push([i, dostal, delay]);
    const m = world.mobs[0]!;
    m.csektor = 1;
    mobsHit(world, m, () => 7);
    const i = fighters.findIndex((f) => f.dostal === 7);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(calls).toEqual([[i, 7, 100]]);
  });
});

describe('hrat_souboj and jadro_souboje', () => {
  it('keeps neco_v_pohybu set for two steps after an action like the 2/0 toggle', () => {
    const { battle, world } = setup();
    world.mobs[0]!.vlajky &= ~MOB_LIVE;
    battle.phase = 'running';
    battle.neco = 0;
    world.motion = true;
    hratSouboj(battle);
    expect(battle.neco).toBe(2);
    expect(jadroReady(battle)).toBe(false);
    hratSouboj(battle);
    expect(battle.neco).toBe(0);
    expect(jadroReady(battle)).toBe(true);
  });

  it('holds the core for minwait steps and runs it at once with nowait', () => {
    const { battle, world } = setup();
    world.mobs[0]!.vlajky &= ~MOB_LIVE;
    battle.phase = 'running';
    battle.neco = 2;
    battle.minwait = 4;
    const states: number[] = [];
    for (let i = 0; i < 5; i++) {
      hratSouboj(battle);
      states.push(battle.neco);
    }
    expect(states).toEqual([2, 2, 2, 0, 2]);
    battle.nowait = true;
    expect(jadroReady(battle)).toBe(true);
  });
});
