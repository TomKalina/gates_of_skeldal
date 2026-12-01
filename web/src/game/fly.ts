import { pushFloorItemGroup } from '../formats/map-file';
import { vypocetZasahu } from './combat';
import { EX_SHIELD_BLOCKING, playerEvents, playerHit, podporaStitu, type Fighter } from './fighters';
import { VLS } from './inventory';
import { ItemPlace, ItemType, type ItemDef } from './items';
import { MOB_START, type Mob } from './mobs';
import { MOB_BIG, MOB_PASSABLE, mobHit, spreadNoise, type MobWorld } from './mob-world';

export const FLY_NEHMOTNA = 1;
export const FLY_DESTROY = 2;
export const FLY_DESTROY_SEQ = 4;
export const FLY_NEDULEZITA = 8;
export const FLY_IN_FLY = 16;
export const FLY_BURNT = 32;
export const FLY_UNUSED = 64;
const ITF_DESTROY = 0x1;
const SD_THING_IMPS = 0x8;
const S_DIRA = 11;
const S_TELEPORT = 12;

export interface Fly {
  sector: number;
  smer: number;
  xpos: number;
  ypos: number;
  zpos: number;
  items: number[];
  counter: number;
  animPos: number;
  flags: number;
  owner: number;
  speed: number;
  velocity: number;
  hitBonus: number;
  damage: number;
  lives: number;
  noDrop?: boolean;
}

export interface FlyContext {
  world: MobWorld;
  items: readonly ItemDef[];
  fighters: () => Fighter[];
  itemSound?: (item: number, sector: number) => void;
}

function item(ctx: FlyContext, fl: Fly): ItemDef | undefined {
  return ctx.items[(fl.items[0] ?? 0) - 1];
}

export function throwFly(ctx: FlyContext, picked: number[], x: number, y: number, rovne: boolean, owner: number): Fly {
  const { world } = ctx;
  const weight = Math.abs(picked.reduce((sum, id) => sum + (ctx.items[Math.abs(id) - 1]?.hmotnost ?? 0), 0));
  let speed = weight ? Math.trunc(1000 / weight) + 1 : 24;
  if (speed > 56) speed = 56;
  const first = ctx.items[(picked[0] ?? 0) - 1];
  const fly: Fly = {
    sector: world.party.sector,
    smer: world.party.direction,
    xpos: speed + 1,
    ypos: x > 320 ? 32 : -32,
    zpos: 128 - Math.trunc((y * 128) / 360),
    items: picked,
    counter: 0,
    animPos: 0,
    flags: (rovne ? FLY_NEHMOTNA : 0) | ((first?.flags ?? 0) & ITF_DESTROY ? FLY_DESTROY : 0),
    owner,
    speed,
    velocity: rovne ? 0 : -Math.trunc((360 - y) / 72),
    hitBonus: 0,
    damage: 0,
    lives: 0,
  };
  world.flies ??= [];
  world.flies.unshift(fly);
  return fly;
}

function stopFly(ctx: FlyContext, p: Fly, noise: boolean): void {
  if (noise && ~p.flags & FLY_NEDULEZITA) spreadNoise(ctx.world, p.sector);
  if (!(p.flags & FLY_DESTROY)) ctx.itemSound?.(p.items[0] ?? 0, p.sector);
  if (!(p.flags & FLY_DESTROY) && !p.noDrop) {
    const side = p.xpos >= 0 ? (p.smer + (p.ypos > 0 ? 1 : 0)) & 3 : (p.smer + (p.ypos < 0 ? 1 : 0) + 2) & 3;
    pushFloorItemGroup(ctx.world.map, p.sector, side, p.items);
  }
  p.flags |= FLY_BURNT;
}

function interruptFly(ctx: FlyContext, p: Fly): void {
  if (p.flags & FLY_DESTROY_SEQ) return;
  p.speed = 0;
  if (p.flags & FLY_DESTROY) {
    p.flags |= FLY_DESTROY_SEQ | FLY_NEHMOTNA;
    p.animPos = 3;
    p.velocity = 0;
    ctx.itemSound?.(p.items[0] ?? 0, p.sector);
  } else if (p.velocity === 0) stopFly(ctx, p, true);
  else if (p.velocity < 10) p.velocity = 10;
}

function livingOn(ctx: FlyContext, sector: number): Fighter[] {
  return ctx.fighters().filter((f) => f.lives > 0 && f.sektor >= 0 && f.sektor === sector);
}

function hitParty(ctx: FlyContext, sector: number, fl: Fly, it: ItemDef, all: boolean): boolean {
  const living = livingOn(ctx, sector);
  let kolik = living.length;
  const targets = all ? living : living.length ? [living[ctx.world.rnd(living.length)]!] : [];
  for (const p of targets) {
    const vls = [...p.vlastnosti];
    if ((ctx.world.extras ?? 0) & EX_SHIELD_BLOCKING) podporaStitu(p, vls, ctx.items);
    else if (!all && (p.kondice < Math.trunc(p.vlastnosti[VLS.POHYB]! / 2) || p.vlastnosti[VLS.POHYB]! < 4)) kolik = 999;
    else if (!all) p.kondice--;
    const amount = vypocetZasahu(it.zmeny, vls, kolik, fl.damage, fl.hitBonus, false, ctx.world.rnd);
    const death = playerHit(p, amount, ctx.world.battle, ctx.items, true);
    if (death && fl.owner && ctx.world.hlubinaLevel) {
      const m = ctx.world.mobs[-fl.owner - 1];
      if (m) m.lives = 0;
    }
    if (amount > 0 && playerEvents.audible) ctx.world.sound?.(`JAUU${ctx.world.rnd(2) + 1}${p.character.female ? 'F' : 'M'}.WAV`, ctx.world.party.sector, sector);
  }
  return targets.length > 0;
}

export function zasahVeci(ctx: FlyContext, sector: number, fl: Fly): boolean {
  const { world } = ctx;
  const it = item(ctx, fl);
  if (!it) return false;
  if (fl.flags & FLY_DESTROY_SEQ || !fl.speed) return false;
  const mobNum = world.mobMap[sector] ?? 0;
  const partyHere = livingOn(ctx, sector).length > 0;
  const setAttacker = () => {
    if (world.combat && fl.owner > 0) world.combat.selectPlayer = fl.owner - 1;
  };
  if (fl.flags & FLY_DESTROY) {
    if (mobNum && fl.owner >= 0) {
      setAttacker();
      if (it.druh !== ItemType.VRHACI) return true;
      if (it.magie) world.areaCast?.(it.spell, sector, fl.owner);
      let m1 = world.mobs[mobNum - MOB_START]!;
      let m2 = m1.next ? world.mobs[m1.next - MOB_START]! : null;
      if (m2 && m2.vlajky & MOB_PASSABLE) m2 = null;
      if (m1.vlajky & MOB_PASSABLE) {
        if (!m2) return false;
        m1 = m2;
        m2 = null;
      }
      const chaos = m2 ? 2 : 1;
      mobHit(world, m1, vypocetZasahu(it.zmeny, m1.vlastnosti, chaos, fl.damage, fl.hitBonus, false, world.rnd));
      m1.dir = (fl.smer + 2) & 3;
      if (m2) {
        mobHit(world, m2, vypocetZasahu(it.zmeny, m1.vlastnosti, 2, fl.damage, fl.hitBonus, false, world.rnd));
        m2.dir = (fl.smer + 2) & 3;
      }
      return true;
    }
    if (partyHere && (fl.owner <= 0 || livingOn(ctx, sector).length > 2)) {
      if (it.druh !== ItemType.VRHACI) return true;
      if (it.magie) world.areaCast?.(it.spell, sector, fl.owner);
      return hitParty(ctx, sector, fl, it, true);
    }
    return false;
  }
  if (mobNum && fl.owner >= 0) {
    setAttacker();
    if (it.druh !== ItemType.VRHACI) return true;
    let m1 = world.mobs[mobNum - MOB_START]!;
    const m2 = m1.next ? world.mobs[m1.next - MOB_START]! : null;
    if (m2) {
      const offsets = [
        [fl.ypos, 32],
        [-32, fl.ypos],
        [-fl.ypos, -32],
        [32, -fl.ypos],
      ][fl.smer & 3]!;
      const [x1, y1] = offsets as [number, number];
      const d1 = Math.abs(x1 - m1.locx + 128) + Math.abs(y1 - m1.locy + 128);
      const d2 = Math.abs(x1 - m2.locx + 128) + Math.abs(y1 - m2.locy + 128);
      if (d1 > d2) m1 = m2;
    }
    if (m1.vlajky & MOB_PASSABLE) return false;
    mobHit(world, m1, vypocetZasahu(it.zmeny, m1.vlastnosti, (m2 ? 1 : 0) + 1, fl.damage, fl.hitBonus, false, world.rnd));
    fl.flags |= FLY_DESTROY;
    if (it.umisteni !== ItemPlace.SIP && !(it.flags & ITF_DESTROY)) {
      const slot = m1.inv.indexOf(0);
      if (slot >= 0) m1.inv[slot] = fl.items[0]!;
      else fl.flags &= FLY_DESTROY;
    }
    m1.dir = (fl.smer + 2) & 3;
    return true;
  }
  if (partyHere && (fl.owner <= 0 || livingOn(ctx, sector).length > 2)) {
    if (it.druh !== ItemType.VRHACI) return true;
    fl.flags |= FLY_DESTROY;
    fl.speed = 0;
    return hitParty(ctx, sector, fl, it, false);
  }
  return false;
}

function duplicFly(p: Fly): Fly {
  return { ...p, items: [...p.items] };
}

export function calcFly(ctx: FlyContext): void {
  const { world } = ctx;
  const flies = world.flies ?? [];
  for (const p of [...flies]) {
    p.xpos += p.speed;
    if (p.flags & FLY_BURNT) {
      if (p.flags & FLY_UNUSED) flies.splice(flies.indexOf(p), 1);
      continue;
    }
    if (!(p.flags & FLY_NEHMOTNA)) p.velocity += 1;
    p.zpos -= p.velocity;
    if (!(p.flags & FLY_NEDULEZITA)) world.motion = true;
    if (p.zpos > 110) p.zpos = 110;
    if (p.zpos <= 20) {
      const sectorData = world.map.sectors[p.sector];
      if (sectorData?.sectorType === S_DIRA) {
        p.speed = 0;
        if (p.zpos <= -128) {
          p.sector = sectorData.sectorTag ?? p.sector;
          p.zpos = 256;
        }
      } else stopFly(ctx, p, true);
      continue;
    }
    if (p.flags & FLY_IN_FLY && p.xpos > -16 && zasahVeci(ctx, p.sector, p)) {
      interruptFly(ctx, p);
      continue;
    }
    if (p.xpos > 63) {
      p.flags |= FLY_IN_FLY;
      p.xpos -= 127;
      const next = world.map.sectors[p.sector]?.stepNext[p.smer] ?? 0;
      if (p.sector !== 0 && !((world.map.sides[p.sector * 4 + p.smer]?.flags ?? 0) & SD_THING_IMPS)) {
        p.sector = next;
        const sectorData = world.map.sectors[p.sector];
        if (sectorData?.sectorType === S_TELEPORT && sectorData.sectorTag) p.sector = sectorData.sectorTag;
      } else {
        p.xpos += 127 - p.speed;
        if (!zasahVeci(ctx, p.sector, p) && p.lives) p.lives--;
        if (p.lives) {
          const q = duplicFly(p);
          q.smer = (p.smer + 1) & 3;
          const z = duplicFly(p);
          z.smer = (p.smer - 1) & 3;
          flies.unshift(q, z);
        }
        interruptFly(ctx, p);
      }
    } else if (p.counter++ > 100) {
      zasahVeci(ctx, p.sector, p);
      interruptFly(ctx, p);
    }
  }
}

export function buildFlyMap(ctx: FlyContext): Fly[] {
  const visible: Fly[] = [];
  for (const p of ctx.world.flies ?? []) {
    if (p.flags & (FLY_BURNT | FLY_UNUSED)) {
      p.flags |= FLY_UNUSED;
      continue;
    }
    p.animPos = (p.animPos + 1) & 3;
    visible.push({ ...p });
    if (p.flags & FLY_DESTROY_SEQ && p.animPos === 3) stopFly(ctx, p, true);
  }
  return visible;
}

export function tracePath(world: MobWorld, sector: number, dir: number): number {
  const r = world.rnd(2);
  for (let c = 5; c; c--) {
    let mm = world.mobMap[sector] ?? 0;
    if (mm) {
      const mob = world.mobs[mm - 1]!;
      if (mob.stayStrategy & MOB_BIG) return 0;
      if (mob.next && r === 1) mm = mob.next;
      const m = world.mobs[mm - 1]!;
      const p = [m.locx - 128, m.locy - 128, -(m.locx - 128), -(m.locy - 128)][dir & 3]!;
      if (p < -12) return -24;
      if (p > 12) return 24;
      return 0;
    }
    if ((world.map.sides[sector * 4 + dir]?.flags ?? 0) & SD_THING_IMPS) return -255;
    sector = world.map.sectors[sector]?.stepNext[dir] ?? 0;
  }
  return -255;
}

export function throwDagger(ctx: FlyContext, p: Fighter, where: number, bonus: number): void {
  const ps = tracePath(ctx.world, p.sektor, p.direction);
  if (ps === -255) return;
  const weapon = p.character.wearing[where] ?? 0;
  const fly = throwFly(ctx, [weapon], 320, 100, false, p.index + 1);
  fly.ypos = ps;
  fly.hitBonus = Math.trunc(p.vlastnosti[VLS.OBRAT]! / 10) + bonus;
  fly.damage = 0;
  const inv = [...p.character.inv];
  const wearing = [...p.character.wearing];
  let i = 0;
  for (; i < p.character.invSize; i++) {
    const it = inv[i] ? ctx.items[inv[i]! - 1] : undefined;
    if (it && it.druh === ItemType.VRHACI && it.umisteni === ItemPlace.RUKA) {
      wearing[where] = inv[i]!;
      inv[i] = 0;
      break;
    }
  }
  if (i === p.character.invSize) wearing[where] = 0;
  p.character = { ...p.character, inv, wearing };
}

export function shootArrow(ctx: FlyContext, p: Fighter, bonus: number): boolean {
  const ps = tracePath(ctx.world, p.sektor, p.direction);
  if (ps === -255) return true;
  if (!p.character.arrows) return false;
  const arrow = ctx.items.findIndex((it) => it.umisteni === ItemPlace.SIP && it.userValue === 0);
  if (arrow < 0) return true;
  p.character = { ...p.character, arrows: p.character.arrows - 1 };
  const fly = throwFly(ctx, [arrow + 1], 320, 100, true, p.index + 1);
  fly.ypos = ps;
  const low = p.vlastnosti[VLS.UTOK_L]!;
  const attackRoll = low + ctx.world.rnd(p.vlastnosti[VLS.UTOK_H]! - low);
  fly.hitBonus = attackRoll + Math.trunc(p.vlastnosti[VLS.OBRAT]! / 5) + bonus;
  fly.damage = p.vlastnosti[VLS.DAMAGE]!;
  ctx.world.sound?.(ctx.world.rnd(2) ? 'SIP1.WAV' : 'SIP2.WAV', ctx.world.party.sector);
  ctx.world.motion = true;
  return true;
}

export function mobShoot(ctx: FlyContext, m: Mob): void {
  const arrow = ctx.items.findIndex((it) => it.umisteni === ItemPlace.SIP && it.druh === ItemType.VRHACI);
  if (arrow < 0) return;
  const { world } = ctx;
  const low = m.vlastnosti[VLS.UTOK_L]!;
  const fly: Fly = {
    sector: m.sector,
    smer: m.dir,
    xpos: -63,
    ypos: 0,
    zpos: 80,
    items: [arrow + 1],
    counter: 0,
    animPos: 0,
    flags: FLY_NEHMOTNA,
    owner: -(world.mobs.indexOf(m) + 1),
    speed: 32,
    velocity: 0,
    hitBonus: low + world.rnd(m.vlastnosti[VLS.UTOK_H]! - low + 1) + Math.trunc(m.vlastnosti[VLS.OBRAT]! / 5),
    damage: m.vlastnosti[VLS.DAMAGE]!,
    lives: ctx.items[arrow]?.userValue ?? 0,
  };
  world.flies ??= [];
  world.flies.unshift(fly);
}
