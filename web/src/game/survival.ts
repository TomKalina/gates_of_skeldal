import { playerHit, type Fighter } from './fighters';
import { HODINA, VLS } from './inventory';
import type { ItemDef } from './items';
import { MAX_SLEEP, type ScriptGlobals } from './map-script';

export const ME_SOPKA = 1;
export const ME_LEDOV = 2;
export const REGEN_TIMER = 500;
const SPL_ICE_RES = 0x200;
const SPL_FIRE_RES = 0x400;

export interface SurvivalContext {
  effector: number;
  battle: boolean;
  items: readonly ItemDef[];
  noHungry?: boolean;
}

export function tickTack(globals: ScriptGlobals, num: number): void {
  globals.gameTime += num;
}

export function addSleepTicks(globals: ScriptGlobals, ticks: number): void {
  globals.sleepTicks += ticks;
  if (globals.sleepTicks > MAX_SLEEP) globals.sleepTicks = MAX_SLEEP;
}

export function checkJidloVoda(p: Fighter, ctx: SurvivalContext): boolean {
  if (ctx.noHungry) return false;
  if (p.lives) {
    p.jidlo--;
    p.voda--;
    if (p.jidlo < 0) {
      p.jidlo = 0;
      return true;
    }
    if (p.voda < 0) {
      p.voda = 0;
      playerHit(p, 1, ctx.battle, ctx.items);
      return true;
    }
  }
  return false;
}

export function checkMapSpecials(p: Fighter, ctx: SurvivalContext): boolean {
  let c = false;
  switch (ctx.effector) {
    case ME_SOPKA:
      if (~p.vlastnosti[VLS.KOUZLA]! & SPL_FIRE_RES) {
        playerHit(p, 10, ctx.battle, ctx.items);
        c = true;
      }
      break;
    case ME_LEDOV:
      if (~p.vlastnosti[VLS.KOUZLA]! & SPL_ICE_RES) {
        playerHit(p, 10, ctx.battle, ctx.items);
        c = true;
      }
      break;
  }
  return c;
}

export function umiraniPostavy(p: Fighter): void {
  p.kondice = Math.max(0, p.kondice - Math.trunc(p.vlastnosti[VLS.KONDIC]! / 4));
}

export function pomalaRegeneracePostavy(p: Fighter, ctx: SurvivalContext): void {
  checkMapSpecials(p, ctx);
  if (checkJidloVoda(p, ctx)) return;
  if (p.utek) {
    p.utek = 0;
    if (p.kondice > 0) p.kondice -= 1;
    return;
  }
  p.kondice += Math.trunc((p.vlastnosti[VLS.VPREG]! + 9) / 10);
  if (p.kondice > p.vlastnosti[VLS.KONDIC]!) p.kondice = p.vlastnosti[VLS.KONDIC]!;
  let mreg = Math.trunc((p.vlastnosti[VLS.MPREG]! + 9) / 10);
  const mmax = p.vlastnosti[VLS.MAXMANA]!;
  if (p.mana + mreg > mmax) mreg = mmax - p.mana;
  if (mreg > 0) p.mana += mreg;
}

export function sleepRegenerace(p: Fighter, ctx: SurvivalContext): boolean {
  if (!p.lives && p.kondice > 0) p.lives = 1;
  if (p.lives) {
    if (checkJidloVoda(p, ctx)) return true;
    p.kondice += p.vlastnosti[VLS.VPREG]!;
    p.lives += p.vlastnosti[VLS.HPREG]!;
    if (p.kondice > p.vlastnosti[VLS.KONDIC]!) p.kondice = p.vlastnosti[VLS.KONDIC]!;
    if (p.lives > p.vlastnosti[VLS.MAXHIT]!) p.lives = p.vlastnosti[VLS.MAXHIT]!;
    let mreg = p.vlastnosti[VLS.MPREG]!;
    const mmax = p.vlastnosti[VLS.MAXMANA]!;
    if (p.mana + mreg > mmax) mreg = mmax - p.mana;
    if (mreg > 0) p.mana += mreg;
  }
  return false;
}

export function regenerateParty(fighters: readonly Fighter[], ctx: SurvivalContext): void {
  for (const p of fighters) {
    if (p.lives) pomalaRegeneracePostavy(p, ctx);
    else umiraniPostavy(p);
  }
}

export interface RegenHost {
  globals: ScriptGlobals;
  withParty<T>(fn: (fighters: Fighter[]) => T): T;
  context(): SurvivalContext;
  spellRound(): void;
  timerEvents(): boolean;
  onRound(): void;
}

export function realRegeneration(host: RegenHost): void {
  host.withParty((fighters) => regenerateParty(fighters, host.context()));
  host.spellRound();
  addSleepTicks(host.globals, Math.trunc(MAX_SLEEP / 30));
  tickTack(host.globals, 1);
  host.timerEvents();
  host.onRound();
}

export interface SleepHost extends RegenHost {
  startSleep(): boolean;
  endSleep(): void;
  sleepEnemy(regen: boolean): void;
  checkPlayersPlace(): void;
  battle(): boolean;
}

export interface SleepState {
  hours: number;
  stopped: boolean;
  resume: boolean;
  breakSleep: boolean;
}

export function startSleep(host: SleepHost): SleepState | null {
  if (!host.globals.sleepTicks) return null;
  if (!host.startSleep()) return null;
  return { hours: 0, stopped: false, resume: false, breakSleep: false };
}

export function sleepStep(host: SleepHost, state: SleepState): number | null {
  const g = host.globals;
  if (state.resume) {
    state.resume = false;
    host.sleepEnemy(true);
    host.checkPlayersPlace();
  } else {
    if (!g.sleepTicks || state.stopped) {
      state.stopped = true;
      return null;
    }
    state.breakSleep = false;
    if (!(g.sleepTicks % 6)) {
      if (g.sleepTicks % HODINA === 0) {
        host.withParty((fighters) => {
          for (const p of fighters) if (sleepRegenerace(p, host.context())) state.breakSleep = true;
        });
        state.resume = true;
        return state.hours++;
      }
      host.sleepEnemy(false);
      host.checkPlayersPlace();
    }
  }
  if (host.battle()) state.breakSleep = true;
  host.withParty((fighters) => {
    const ctx = host.context();
    for (const p of fighters) {
      const a = checkJidloVoda(p, ctx);
      const b = checkMapSpecials(p, ctx);
      if (a || b) state.breakSleep = true;
    }
  });
  host.spellRound();
  g.sleepTicks--;
  tickTack(g, 1);
  if (!host.timerEvents() || state.breakSleep || !g.sleepTicks) state.stopped = true;
  return null;
}

export function endSleep(host: SleepHost): void {
  host.endSleep();
}
