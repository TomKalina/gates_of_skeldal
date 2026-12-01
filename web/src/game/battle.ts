import { vypocetZasahu } from './combat';
import { calcFly, mobShoot, shootArrow, throwDagger, throwFly, type FlyContext } from './fly';
import { getAp, playerCheckDeath, recalcFighter, selectWeapon, SPL_FEAR, SPL_INVIS, SPL_STONED, weaponBonus, weightDefect, type Fighter, type HumAction } from './fighters';
import { destroyItems, duplicItem, isTeleport, S_DIRA } from './map-script';
import { pomalaRegeneracePostavy } from './survival';
import { PO, VLS } from './inventory';
import { ItemType, ItemPlace, type ItemDef } from './items';
import { MOB_START } from './mobs';
import { autoGroup as groupsAutoGroup, checkEndGame, onMap, sortGroups, vyberHrace, zmenSkupinu } from './groups';
import { attackSector, chooseTarget, decideDirection, krokMoba, labyrinthFindPath, mobBattleAction, mobLive, MOB_IN_BATTLE, MOB_LIVE, MOB_WALK, testBattle, type MobWorld } from './mob-world';

export const AC = { ATTACK: 1, MOVE: 2, CANCEL: 3, RUN: 4, ARMOR: 5, STAND: 6, MAGIC: 7, START: 8, THROW: 9 } as const;
const AP_MULTIPLIER = 15;
const SPL_REGEN = 0x100;
const SD_PLAY_IMPS = 0x2;
const ORDER_END_ROUND = -255;

export type BattlePhase = 'programming' | 'running' | 'moving' | 'armor' | 'over';

export interface Battle {
  world: MobWorld;
  phase: BattlePhase;
  order: number[];
  orderPos: number;
  selectPlayer: number;
  plrSwitcher: boolean[];
  pohyblivost: number[];
  round: number;
  counter: number;
  neco: number;
  roundEnd: boolean;
  minwait: number;
  maxwait: number;
  nowait: boolean;
  pgmHelp: number;
  movingPlayer: number;
  groupFlee: boolean;
  hromadnyUtek: number;
  lodka?: () => boolean;
  autoattack: boolean;
  enableSort: boolean;
  attPlayer: number;
  pozdrzeno: number;
  clock?: () => number;
  battleSpeed: number;
  noArrows: number;
  weaponAnim?: (anim: number, mirror: boolean) => boolean;
  weaponRunning?: () => boolean;
  animFrames: number;
  pendingAttack: { p: Fighter; mob: number; chaos: number; bonus: number; ruka: number; it: ItemDef; hitpos: number } | null;
  fear: { p: Fighter; cesta: number[]; i: number; wf: number; until: number; waiting: boolean } | null;
  onRoundEnd?: () => void;
  delayActions?: () => void;
  weaponDone?: () => void;
  redrawScene?: () => void;
  viewSwitched?: () => void;
  buildPlayerMap?: () => void;
  onMagic?: () => void;
  castSpell?: (p: Fighter, data1: number, data2: number) => void;
  thingCast?: (spell: number, p: Fighter, victim: number | null, noanim: boolean) => void;
}

function fighters(b: Battle): Fighter[] {
  return b.world.combat!.fighters;
}

function hit(b: Battle) {
  return (att: readonly number[], def: readonly number[], chaos: number, bonus = 0, finesse = true) => vypocetZasahu(att, def, chaos, bonus, 0, finesse, b.world.rnd);
}

export function createBattle(world: MobWorld): Battle {
  world.hitFormula = (att, def, chaos) => vypocetZasahu(att, def, chaos, 0, 0, true, world.rnd);
  world.shoot = (m) => mobShoot({ world, items: world.combat!.items, fighters: () => world.combat!.fighters }, m);
  return {
    world,
    phase: 'programming',
    order: [],
    orderPos: 0,
    selectPlayer: 0,
    plrSwitcher: world.combat!.fighters.map(() => false),
    pohyblivost: world.combat!.fighters.map(() => 0),
    round: 0,
    counter: 0,
    neco: 1,
    roundEnd: false,
    minwait: 0,
    maxwait: -1,
    nowait: false,
    pgmHelp: 0,
    movingPlayer: -1,
    groupFlee: false,
    hromadnyUtek: 0,
    autoattack: false,
    enableSort: false,
    attPlayer: attPlayer(world),
    pozdrzeno: 0,
    battleSpeed: 5,
    noArrows: -1,
    animFrames: 0,
    pendingAttack: null,
    fear: null,
  };
}

function attPlayer(world: MobWorld): number {
  const i = world.combat!.fighters.findIndex((f) => f.sektor === world.attSector && onMap(f));
  return i >= 0 ? i : 0xff;
}

export function curGroup(b: Battle): number {
  return b.world.party.curGroup ?? 1;
}

function setView(b: Battle, sector: number, dir: number): void {
  b.world.party.sector = sector;
  b.world.party.direction = dir & 3;
}

function autoGroup(b: Battle): void {
  const { party } = b.world;
  party.curGroup = groupsAutoGroup(fighters(b), { sector: party.sector, dir: party.direction }, curGroup(b));
}

function selectFighter(b: Battle, i: number): void {
  b.selectPlayer = i;
  b.world.combat!.selectPlayer = i;
}

export function zmenSkupinuBattle(b: Battle, i: number): void {
  const p = fighters(b)[i];
  if (!p) return;
  const r = zmenSkupinu(fighters(b), p);
  if (!r) return;
  b.world.party.curGroup = r.curGroup;
  setView(b, r.view.sector, r.view.dir);
}

export function pozdrzAkci(b: Battle): void {
  if (b.clock) b.pozdrzeno = b.clock() + Math.trunc((b.battleSpeed * 2000) / 6);
}

export function prejdiNaPohled(b: Battle, p: Fighter): void {
  setView(b, p.sektor, p.direction);
  pozdrzAkci(b);
  b.redrawScene?.();
  b.viewSwitched?.();
}

export function groupSortOf(b: Battle): number[] {
  return sortGroups(fighters(b), b.enableSort);
}

export function startRound(b: Battle): void {
  b.round++;
  for (const m of b.world.mobs) {
    if (m.vlajky & MOB_LIVE) {
      m.actions = getAp(m.vlastnosti);
      m.walkData = 0;
    }
  }
  b.plrSwitcher = b.plrSwitcher.map(() => false);
  fighters(b).forEach((p, i) => {
    p.programovano = 0;
    if (p.kondice && p.lives && onMap(p)) {
      b.pohyblivost[i] = (b.pohyblivost[i] ?? 0) + p.vlastnosti[VLS.POHYB]!;
      p.actions = Math.max(1, Math.trunc(p.vlastnosti[VLS.POHYB]! / 15));
    } else p.actions = 0;
    p.program = [];
    p.cursor = 0;
  });
  autoGroup(b);
  selectFighter(b, vyberHrace(fighters(b), b.attPlayer, curGroup(b)));
  zmenSkupinuBattle(b, b.selectPlayer);
  const sel = fighters(b)[b.selectPlayer];
  if (sel) setView(b, sel.sektor, sel.direction);
  b.redrawScene?.();
  b.phase = 'programming';
}

export function startBattle(b: Battle): void {
  b.pohyblivost = b.pohyblivost.map(() => 0);
  b.round = 0;
  startRound(b);
  if (b.world.surprise) beginRound(b, true);
}

function nextFighter(b: Battle): void {
  const list = fighters(b);
  const sort = groupSortOf(b);
  let i = Math.max(0, sort.indexOf(b.selectPlayer));
  const cd = list[b.selectPlayer]?.groupnum ?? 0;
  let j = 12;
  let sel = b.selectPlayer;
  do {
    i++;
    if (i >= sort.length) i = 0;
    sel = sort[i]!;
    j--;
  } while ((!onMap(list[sel]!) || !list[sel]!.actions || (list[sel]!.groupnum !== cd && j > 6)) && j);
  selectFighter(b, sel);
  const p = list[sel]!;
  setView(b, p.sektor, p.direction);
  b.world.party.curGroup = p.groupnum;
}

export function nextFighterUser(b: Battle): void {
  const list = fighters(b);
  const sort = groupSortOf(b);
  let i = Math.max(0, sort.indexOf(b.selectPlayer));
  let j = 6;
  let k = b.selectPlayer;
  do {
    i++;
    if (i >= sort.length) i = 0;
    k = sort[i]!;
    j--;
  } while ((!list[k]!.lives || !onMap(list[k]!)) && j);
  selectFighter(b, k);
  const p = list[k]!;
  setView(b, p.sektor, p.direction);
  b.world.party.curGroup = p.groupnum;
}

function actionChosen(b: Battle, d: number): void {
  const p = fighters(b)[b.selectPlayer]!;
  if (d === AC.STAND || d === AC.RUN) p.actions = 0;
  else p.actions--;
  p.programovano++;
  if (!p.actions) nextFighter(b);
}

function cancelActions(b: Battle): void {
  const p = fighters(b)[b.selectPlayer]!;
  p.program = [];
  p.actions = getAp(p.vlastnosti);
  p.programovano = 0;
  p.utek = 0;
}

export function addPcAction(b: Battle, d: number): void {
  if (b.phase !== 'programming') return;
  const p = fighters(b)[b.selectPlayer];
  if (!p) return;
  const items = b.world.combat!.items;
  if (d === AC.CANCEL) {
    cancelActions(b);
    b.groupFlee = false;
    return;
  }
  if (d === AC.START) {
    beginRound(b, false);
    return;
  }
  if (d === AC.THROW) return;
  const lodka = b.lodka?.() ?? false;
  if (d === AC.RUN && lodka) {
    b.groupFlee = true;
    return;
  }
  if (d === AC.RUN) p.utek = 5 + p.actions;
  if (!p.actions || (d === AC.MOVE && lodka)) return;
  p.direction = b.world.party.direction;
  if (d === AC.MAGIC) {
    b.onMagic?.();
    return;
  }
  const action: HumAction = { action: d, data1: d === AC.ATTACK ? selectWeapon(p, items, b.world.rnd) : 0, data2: 0 };
  p.program.push(action);
  actionChosen(b, d);
}

export function addMagicAction(b: Battle, data1: number, data2: number): void {
  const p = fighters(b)[b.selectPlayer];
  if (!p || b.phase !== 'programming') return;
  p.direction = b.world.party.direction;
  p.program.push({ action: AC.MAGIC, data1, data2 });
  actionChosen(b, AC.MAGIC);
}

function usePohyblivost(b: Battle, index: number): void {
  const counter = b.pohyblivost[index] ?? 0;
  const use = Math.trunc(counter / AP_MULTIPLIER) * AP_MULTIPLIER;
  b.pohyblivost[index] = counter - Math.min(use, counter);
}

export function beginRound(b: Battle, prekvapeni: boolean): void {
  b.buildPlayerMap?.();
  const { world } = b;
  const items = world.combat!.items;
  fighters(b).forEach((p, index) => {
    if (!onMap(p)) return;
    let sect = p.sektor;
    const dir = p.direction;
    let monster = false;
    let monsterFar = false;
    let near = true;
    let counter = 5;
    usePohyblivost(b, index);
    while (~(world.map.sides[sect * 4 + dir]?.flags ?? 0) & SD_PLAY_IMPS) {
      sect = world.map.sectors[sect]?.stepNext[dir] ?? 0;
      if (fighters(b).filter((h) => h.lives && onMap(h) && h.sektor === sect).length > 2) break;
      const m1 = (world.mobMap[sect] ?? 0) - MOB_START;
      const m2 = m1 >= 0 ? world.mobs[m1]!.next - MOB_START : -1;
      if ((m1 >= 0 && world.mobs[m1]!.vlajky & MOB_IN_BATTLE) || (m2 >= 0 && world.mobs[m2]!.vlajky & MOB_IN_BATTLE)) {
        if (near) monster = true;
        else monsterFar = true;
      }
      near = false;
      counter--;
      if (!counter) break;
    }
    const w1 = p.character.wearing[PO.RUKA_L] ?? 0;
    const w2 = p.character.wearing[PO.RUKA_R] ?? 0;
    const dw1 = w1 ? (items[w1 - 1]?.druh ?? -1) : -1;
    const dw2 = w2 ? (items[w2 - 1]?.druh ?? -1) : -1;
    let w = 0;
    if ((dw1 === ItemType.STRELNA && p.character.arrows) || dw1 === ItemType.VRHACI) w |= 1;
    if ((dw2 === ItemType.STRELNA && p.character.arrows) || dw2 === ItemType.VRHACI) w |= 2;
    if (w === 0) w = selectWeapon(p, items, world.rnd);
    else if (w === 3) {
      w = selectWeapon(p, items, world.rnd);
      monster ||= monsterFar;
    } else {
      w--;
      monster ||= monsterFar;
    }
    if (b.groupFlee) {
      p.programovano = 1;
      p.program = [{ action: AC.RUN, data1: 0, data2: 0 }, ...p.program.slice(1)];
    } else if (!p.programovano && p.lives) {
      if (prekvapeni || !p.actions || !b.autoattack || !monster) {
        p.programovano++;
        p.program = [{ action: AC.STAND, data1: 0, data2: 0 }];
      } else {
        p.program = Array.from({ length: p.actions }, () => ({ action: AC.ATTACK, data1: w, data2: 0 }));
        p.programovano = p.actions;
      }
    } else if (!p.lives) p.kondice = Math.max(0, p.kondice - Math.trunc(p.vlastnosti[VLS.KONDIC]! / 4));
    p.cursor = 0;
  });
  const order: number[] = [];
  world.mobs.forEach((m, i) => {
    if (m.vlajky & MOB_LIVE && m.vlajky & MOB_IN_BATTLE) for (let j = 0; j < m.actions; j++) order.push(i + 1);
  });
  fighters(b).forEach((p, i) => {
    if (onMap(p)) for (let j = 0; j < p.programovano; j++) order.push(-i - 1);
  });
  for (let i = 0; i < order.length; i++) {
    const j = world.rnd(order.length);
    const t = order[j]!;
    order[j] = order[i]!;
    order[i] = t;
  }
  order.push(ORDER_END_ROUND, 0);
  b.order = order;
  b.orderPos = 0;
  b.phase = 'running';
}

function useWeapon(b: Battle, p: Fighter, ruka: number): void {
  const { world } = b;
  const combat = world.combat!;
  const items = combat.items;
  p.kondice -= weightDefect(p, items) + 1;
  if (ruka === 2) ruka = b.plrSwitcher[p.index] ? 1 : 0;
  const where = PO.RUKA_L + ruka;
  const itm = p.character.wearing[where] ?? 0;
  if (p.stareVls[VLS.KOUZLA]! & SPL_INVIS) {
    p.stareVls[VLS.KOUZLA] = p.stareVls[VLS.KOUZLA]! & ~SPL_INVIS;
    recalcFighter(p, items);
  }
  combat.vybranaZbran = itm;
  const bonus = weaponBonus(p, items, itm);
  const it = itm ? items[itm - 1] : undefined;
  for (let k = 0; k < 3; k++) p.vlastnosti[VLS.MGSIL_L + k] = it ? (it.zmeny[VLS.MGSIL_L + k] ?? 0) : 0;
  if (!it || it.druh === ItemType.UTOC) {
    const target = chooseTarget(world, p.sektor, p.direction);
    if (!target) return;
    prejdiNaPohled(b, p);
    const ruk = !it || it.umisteni === ItemPlace.OBOUR ? 0 : where;
    if (it && it.weaponAttack && b.weaponAnim?.(it.weaponAttack, ruka === 0)) {
      b.animFrames = 0;
      b.pendingAttack = { p, mob: target.mob, chaos: target.chaos, bonus, ruka: ruk, it, hitpos: it.hitpos };
      return;
    }
    resolveAttack(b, p, target.mob, target.chaos, bonus, ruk, it);
  } else {
    prejdiNaPohled(b, p);
    if (it.druh === ItemType.VRHACI) throwDagger(flyContext(b), p, where, bonus);
    else if (it.druh === ItemType.STRELNA && !shootArrow(flyContext(b), p, bonus)) b.noArrows = p.index;
    else if (it.druh === ItemType.SVITEK) pouzijSvitek(b, p, where);
  }
}

function resolveAttack(b: Battle, p: Fighter, mob: number, chaos: number, bonus: number, ruka: number, it: ItemDef | undefined): void {
  const { world } = b;
  if (attackSector(world, p, world.mobs[mob]!, chaos, bonus, ruka, p.direction, hit(b)) > 0 && it) {
    const roll = world.rnd(100) + 1;
    if (roll < it.magie) b.thingCast?.(it.spell, p, mob, true);
  }
}

function pouzijSvitek(b: Battle, p: Fighter, ruka: number): void {
  const items = b.world.combat!.items as ItemDef[];
  let it = (p.character.wearing[ruka] ?? 0) - 1;
  b.thingCast?.(items[it]?.spell ?? 0, p, null, false);
  const wearing = [...p.character.wearing];
  if (items[it]?.magie === 1) {
    destroyItems(items, [it + 1]);
    wearing[ruka] = 0;
  } else {
    wearing[ruka] = duplicItem(items, it + 1);
    it = wearing[ruka] - 1;
    const copy = items[it];
    if (copy) copy.magie--;
  }
  p.character = { ...p.character, wearing };
}

export function flyContext(b: Battle): FlyContext {
  return { world: b.world, items: b.world.combat!.items, fighters: () => b.world.combat!.fighters };
}

export function addThrow(b: Battle, item: number, xa: number, ya: number): boolean {
  if (b.phase !== 'programming') return false;
  const p = fighters(b)[b.selectPlayer];
  if (!p || !p.actions) return false;
  p.program.push({ action: AC.THROW, data1: Math.trunc(xa / 4) + Math.trunc(ya / 2) * 256, data2: item });
  actionChosen(b, AC.THROW);
  return true;
}

export function konecKola(b: Battle): void {
  endRound(b);
}

function endRound(b: Battle): void {
  const items = b.world.combat!.items;
  for (const h of fighters(b)) {
    h.program = [];
    h.programovano = 0;
    if (h.vlastnosti[VLS.KOUZLA]! & SPL_REGEN && h.lives) h.lives += 3;
    playerCheckDeath(h, b.world.battle, true, items);
    if (h.lives > h.vlastnosti[VLS.MAXHIT]!) h.lives = h.vlastnosti[VLS.MAXHIT]!;
  }
  for (const m of b.world.mobs) {
    if (m.vlajky & MOB_LIVE && m.vlastnosti[VLS.KOUZLA]! & SPL_REGEN) m.lives = Math.min(m.vlastnosti[VLS.MAXHIT]!, m.lives + 3);
  }
  autoGroup(b);
  b.onRoundEnd?.();
  removeDeadStoned(b.world.combat!.fighters);
}

export function removeDeadStoned(list: Fighter[]): void {
  let j = 0;
  for (const h of list) {
    if (h.lives || ~h.vlastnosti[VLS.KOUZLA]! & SPL_STONED) {
      h.index = j;
      list[j++] = h;
    }
  }
  list.length = j;
}

export function battleOver(b: Battle): 0 | 1 | 2 {
  return checkEndGame(fighters(b), curGroup(b));
}

function checkMobsBattle(b: Battle): void {
  b.world.battle = b.world.mobs.some((m) => m.vlajky & MOB_LIVE && m.vlajky & MOB_IN_BATTLE);
}

function runPlayerAction(b: Battle, index: number): 'repeat' | 'done' {
  const p = fighters(b)[index]!;
  b.selectPlayer = index;
  b.world.combat!.selectPlayer = index;
  if (!p.programovano || !p.lives) return 'done';
  b.plrSwitcher[index] = !b.plrSwitcher[index];
  b.world.party.curGroup = p.groupnum;
  const action = p.program[p.cursor];
  if (action && (p.kondice || action.action === AC.STAND)) {
    const items = b.world.combat!.items;
    if (p.vlastnosti[VLS.KOUZLA]! & SPL_FEAR && strachPostavy(b, p)) {
      b.world.motion = true;
      if (b.fear) return 'done';
    } else if (b.groupFlee) {
      b.groupFlee = false;
      groupFleeStart(b, p);
    } else switch (action.action) {
      case AC.MOVE: {
        const wf = weightDefect(p, items) + 1;
        p.actions++;
        p.kondice -= p.actions * wf;
        if (p.kondice < 0) {
          p.actions += p.kondice * wf;
          p.kondice = 0;
          if (p.actions < 0) {
            p.actions = 0;
            break;
          }
        }
        setView(b, p.sektor, p.direction);
        startMoving(b, index);
        break;
      }
      case AC.ATTACK:
        useWeapon(b, p, action.data1);
        if (action.data1 === 2 && b.plrSwitcher[index]) {
          b.world.motion = true;
          return 'repeat';
        }
        break;
      case AC.ARMOR:
        b.movingPlayer = index;
        b.phase = 'armor';
        break;
      case AC.STAND:
        pomalaRegeneracePostavy(p, { effector: b.world.map.mapEffector ?? 0, battle: b.world.battle, items: b.world.combat!.items });
        break;
      case AC.RUN:
        flee(b, p);
        break;
      case AC.THROW:
        prejdiNaPohled(b, p);
        throwFly(flyContext(b), [action.data2], (action.data1 & 0xff) * 4, (action.data1 >> 8) * 2, false, index + 1);
        break;
      case AC.MAGIC:
        prejdiNaPohled(b, p);
        b.castSpell?.(p, action.data1, action.data2);
        break;
    }
  }
  finishPlayerAction(b, p);
  return 'done';
}

function finishPlayerAction(b: Battle, p: Fighter): void {
  b.world.motion = true;
  p.cursor++;
  p.programovano--;
}

export const FEAR_STEP_MS = 200;

export function strachPostavy(b: Battle, p: Fighter): boolean {
  const world = b.world;
  const map = world.map;
  const wf = weightDefect(p, world.combat!.items) + 1;
  prejdiNaPohled(b, p);
  world.party.curGroup = p.groupnum;
  b.selectPlayer = p.index;
  world.combat!.selectPlayer = p.index;
  let last = 0;
  const valid = (sector: number): boolean => {
    last = sector;
    if (world.mobMap[sector]) return false;
    const pp = map.sectors[sector]?.sectorType ?? 0;
    if (pp === S_DIRA || isTeleport(pp)) return false;
    for (let i = 0; i < 4; i++) {
      const n = map.sectors[sector]?.stepNext[i] ?? 0;
      if (n && world.mobMap[n]) return false;
    }
    return true;
  };
  labyrinthFindPath(world, p.sektor, 65535, SD_PLAY_IMPS, valid);
  const cesta = labyrinthFindPath(world, p.sektor, last, SD_PLAY_IMPS, valid);
  if (!cesta || !cesta.length) return false;
  b.fear = { p, cesta, i: 0, wf, until: 0, waiting: false };
  fearSteps(b);
  return true;
}

export function fearTick(b: Battle): boolean {
  const f = b.fear;
  if (!f) return true;
  if (!fearSteps(b)) return false;
  finishPlayerAction(b, f.p);
  return true;
}

export function fearSteps(b: Battle): boolean {
  const f = b.fear;
  if (!f) return true;
  const { p, cesta } = f;
  const map = b.world.map;
  for (;;) {
    if (f.waiting) {
      if (b.clock && b.clock() < f.until) return false;
      f.waiting = false;
      p.kondice -= f.wf;
      f.i++;
    }
    if (!(f.i < 6 && f.i < cesta.length && p.kondice)) break;
    let dir = 0;
    while (dir < 4 && map.sectors[p.sektor]?.stepNext[dir] !== cesta[f.i]) dir++;
    p.direction = dir;
    p.sektor = cesta[f.i]!;
    b.buildPlayerMap?.();
    prejdiNaPohled(b, p);
    f.until = b.clock ? b.clock() + FEAR_STEP_MS : 0;
    f.waiting = true;
  }
  p.cursor += p.programovano - 1;
  p.programovano = 1;
  b.fear = null;
  return true;
}

function flee(b: Battle, p: Fighter): void {
  const items = b.world.combat!.items;
  const wf = weightDefect(p, items) + 2;
  p.actions = p.utek;
  if (p.actions) {
    p.kondice -= p.actions * wf;
    if (p.kondice < 0) {
      p.actions += Math.trunc(p.kondice / wf);
      p.kondice = 0;
    }
  }
  startMoving(b, p.index);
  prejdiNaPohled(b, p);
}

function groupFleeStart(b: Battle, p: Fighter): void {
  const items = b.world.combat!.items;
  p.actions = 5;
  b.hromadnyUtek = p.sektor;
  for (const h of fighters(b)) {
    if (h.sektor !== p.sektor || !onMap(h)) continue;
    const wf = weightDefect(h, items) + 2;
    h.kondice -= 5 * wf;
    if (h.kondice < 0) h.kondice = 0;
    if (h !== p) h.programovano = 0;
  }
  startMoving(b, p.index);
  prejdiNaPohled(b, p);
}

function startMoving(b: Battle, index: number): void {
  b.movingPlayer = index;
  b.phase = 'moving';
  autoGroup(b);
  b.redrawScene?.();
}

export interface StepResult {
  ended?: boolean;
  defeated?: boolean;
}

function core(b: Battle): StepResult {
  const { world } = b;
  if (battleOver(b) === 1) {
    b.phase = 'over';
    return { defeated: true };
  }
  world.combat!.vybranaZbran = -1;
  b.roundEnd = false;
  const nxt = b.order[b.orderPos++] ?? 0;
  if (nxt > 0) {
    const m = world.mobs[nxt - 1]!;
    b.nowait = mobBattleAction(world, m) && (b.order[b.orderPos] ?? 0) > 0;
    world.motion = true;
    return {};
  }
  if (nxt === ORDER_END_ROUND) {
    for (const m of world.mobs) {
      if (m.vlajky & MOB_IN_BATTLE) continue;
      testBattle(world, m);
      if (m.vlajky & MOB_LIVE && m.stayStrategy & MOB_WALK) {
        decideDirection(world, m);
        krokMoba(world, m);
      }
    }
    checkMobsBattle(b);
    b.roundEnd = true;
    b.minwait = 16;
    b.maxwait = 32;
    world.motion = true;
    b.nowait = true;
    return {};
  }
  if (nxt < 0) {
    b.nowait = false;
    if (runPlayerAction(b, -nxt - 1) === 'repeat') b.orderPos--;
    return {};
  }
  b.nowait = false;
  endRound(b);
  checkMobsBattle(b);
  if (world.battle) {
    startRound(b);
    return {};
  }
  leaveBattle(b);
  b.phase = 'over';
  return { ended: true };
}

export function battleTick(b: Battle): StepResult {
  const { world } = b;
  if (b.phase === 'programming') {
    if (world.motion || world.busy?.()) b.neco = 1;
    if (b.neco) {
      b.neco = 0;
      world.motion = false;
      world.mobs.forEach((m, i) => {
        if (m.vlajky & MOB_LIVE) mobLive(world, i);
      });
      if (world.motion) b.neco = 1;
      world.motion = false;
    }
    return {};
  }
  if (b.phase !== 'running') return {};
  if (b.fear) {
    fearTick(b);
    return {};
  }
  hratSouboj(b);
  if (!jadroReady(b)) return {};
  return jadroSouboje(b);
}

export function hratSouboj(b: Battle): void {
  const { world } = b;
  if (world.motion || world.busy?.()) b.neco = 1;
  b.neco = b.neco === 2 ? 0 : 2;
  world.motion = false;
  calcFly(flyContext(b));
  world.mobs.forEach((m, i) => {
    if (m.vlajky & MOB_LIVE) mobLive(world, i);
  });
  b.delayActions?.();
  if (world.motion) b.neco = 1;
  world.motion = false;
  if (b.neco) {
    if (++b.counter >= b.maxwait && b.maxwait > 0) b.neco = 0;
  } else if (++b.counter < b.minwait) b.neco = 2;
  if (!b.neco) {
    if (b.clock && b.clock() < b.pozdrzeno) b.neco = 1;
    b.counter = 0;
    b.maxwait = -1;
    b.minwait = 0;
  }
  const pa = b.pendingAttack;
  if (pa && (b.animFrames > pa.hitpos || !b.weaponRunning?.())) {
    b.pendingAttack = null;
    b.weaponDone?.();
    world.combat!.vybranaZbran = pa.it ? world.combat!.items.indexOf(pa.it) + 1 : 0;
    resolveAttack(b, pa.p, pa.mob, pa.chaos, pa.bonus, pa.ruka, pa.it);
    b.neco = 1;
    world.motion = false;
  }
}

export function jadroReady(b: Battle): boolean {
  return b.phase === 'running' && !b.pendingAttack && !b.fear && (!b.neco || !b.world.battle || b.nowait);
}

export function jadroSouboje(b: Battle): StepResult {
  const r = core(b);
  if (b.world.motion) b.neco = 1;
  b.world.motion = false;
  return r;
}

function leaveBattle(b: Battle): void {
  const list = fighters(b);
  let i = list.findIndex((p) => p.sektor === b.world.party.sector && onMap(p) && p.groupnum);
  if (i < 0) i = list.findIndex((p) => p.groupnum && onMap(p));
  const p = list[i];
  if (!p) return;
  b.world.party.curGroup = p.groupnum;
  setView(b, p.sektor, p.direction);
}

export function endMoving(b: Battle): void {
  if (b.phase === 'moving' || b.phase === 'armor') b.phase = 'running';
  b.hromadnyUtek = 0;
}

export function moverCanStep(b: Battle): boolean {
  const p = fighters(b)[b.movingPlayer];
  return Boolean(p && p.actions > 0);
}

export function moverStepped(b: Battle): void {
  const p = fighters(b)[b.movingPlayer];
  if (!p) return;
  p.actions--;
  if (!b.hromadnyUtek) return;
  for (const h of fighters(b)) if (h.lives && onMap(h) && h.sektor === b.hromadnyUtek) h.sektor = p.sektor;
  b.buildPlayerMap?.();
  b.hromadnyUtek = p.sektor;
}
