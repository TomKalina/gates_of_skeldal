import { describe, expect, it } from 'vitest';
import { computeAttributeRanges } from './attribute-wheel';
import { createFighter, type Fighter } from './fighters';
import { maxHlad, VLS } from './inventory';
import { createScriptGlobals, MAX_SLEEP } from './map-script';
import { createCharacter } from './party';
import {
  checkJidloVoda,
  checkMapSpecials,
  endSleep,
  ME_LEDOV,
  ME_SOPKA,
  pomalaRegeneracePostavy,
  realRegeneration,
  regenerateParty,
  sleepRegenerace,
  sleepStep,
  startSleep,
  umiraniPostavy,
  type SleepHost,
  type SurvivalContext,
} from './survival';

const ctx: SurvivalContext = { effector: 0, battle: false, items: [] };

function fighter(i = 0): Fighter {
  return createFighter(createCharacter(`P${i}`, i, computeAttributeRanges(0, 0), () => 0.5), i, []);
}

describe('check_jidlo_voda', () => {
  it('eats and drinks one unit per tick', () => {
    const f = fighter();
    const j = f.jidlo;
    const v = f.voda;
    expect(checkJidloVoda(f, ctx)).toBe(false);
    expect([f.jidlo, f.voda]).toEqual([j - 1, v - 1]);
  });

  it('stops regeneration when starving, without damage', () => {
    const f = fighter();
    f.jidlo = 0;
    const lives = f.lives;
    expect(checkJidloVoda(f, ctx)).toBe(true);
    expect(f.jidlo).toBe(0);
    expect(f.lives).toBe(lives);
  });

  it('hurts one life when thirsty', () => {
    const f = fighter();
    f.voda = 0;
    const lives = f.lives;
    expect(checkJidloVoda(f, ctx)).toBe(true);
    expect(f.lives).toBe(lives - 1);
  });

  it('skips the dead and EX_NOHUNGRY', () => {
    const f = fighter();
    f.lives = 0;
    const j = f.jidlo;
    expect(checkJidloVoda(f, ctx)).toBe(false);
    expect(f.jidlo).toBe(j);
    f.lives = 5;
    expect(checkJidloVoda(f, { ...ctx, noHungry: true })).toBe(false);
    expect(f.jidlo).toBe(j);
  });
});

describe('check_map_specials', () => {
  it('burns in a volcano and freezes on ice unless resistant', () => {
    const f = fighter();
    const lives = f.lives;
    expect(checkMapSpecials(f, { ...ctx, effector: ME_SOPKA })).toBe(true);
    expect(f.lives).toBe(lives - 10);
    f.vlastnosti[VLS.KOUZLA] = 0x200;
    expect(checkMapSpecials(f, { ...ctx, effector: ME_LEDOV })).toBe(false);
    expect(checkMapSpecials(f, ctx)).toBe(false);
  });
});

describe('pomala_regenerace_postavy', () => {
  it('regains a tenth of the regen rates rounded up', () => {
    const f = fighter();
    f.kondice = 0;
    f.mana = 0;
    f.vlastnosti[VLS.VPREG] = 11;
    f.vlastnosti[VLS.MPREG] = 1;
    pomalaRegeneracePostavy(f, ctx);
    expect([f.kondice, f.mana]).toEqual([2, 1]);
  });

  it('loses stamina after fleeing instead', () => {
    const f = fighter();
    f.utek = 3;
    const k = f.kondice;
    pomalaRegeneracePostavy(f, ctx);
    expect([f.utek, f.kondice]).toEqual([0, k - 1]);
  });

  it('does not regenerate while starving', () => {
    const f = fighter();
    f.kondice = 0;
    f.jidlo = 0;
    pomalaRegeneracePostavy(f, ctx);
    expect(f.kondice).toBe(0);
  });
});

describe('umirani_postavy and sleep_regenerace', () => {
  it('drains a quarter of max stamina from the dying', () => {
    const f = fighter();
    f.lives = 0;
    f.kondice = 3;
    umiraniPostavy(f);
    expect(f.kondice).toBe(0);
  });

  it('revives with stamina and regenerates whole rates while sleeping', () => {
    const f = fighter();
    f.lives = 0;
    f.kondice = 1;
    f.mana = 0;
    sleepRegenerace(f, ctx);
    expect(f.lives).toBe(Math.min(1 + f.vlastnosti[VLS.HPREG]!, f.vlastnosti[VLS.MAXHIT]!));
    expect(f.kondice).toBe(Math.min(1 + f.vlastnosti[VLS.VPREG]!, f.vlastnosti[VLS.KONDIC]!));
    expect(f.mana).toBe(Math.min(f.vlastnosti[VLS.MPREG]!, f.vlastnosti[VLS.MAXMANA]!));
  });

  it('regenerates the living and drains the dead', () => {
    const a = fighter(0);
    const b = fighter(1);
    a.kondice = 0;
    b.lives = 0;
    b.kondice = 40;
    regenerateParty([a, b], ctx);
    expect(a.kondice).toBeGreaterThan(0);
    expect(b.kondice).toBe(40 - Math.trunc(b.vlastnosti[VLS.KONDIC]! / 4));
  });
});

function host(fighters: Fighter[]): SleepHost & { log: string[] } {
  const globals = createScriptGlobals();
  const log: string[] = [];
  return {
    log,
    globals,
    withParty: (fn) => fn(fighters),
    context: () => ctx,
    spellRound: () => log.push('spell'),
    timerEvents: () => {
      log.push(`timer${globals.gameTime}`);
      return true;
    },
    onRound: () => log.push('round'),
    startSleep: () => true,
    endSleep: () => log.push('end'),
    sleepEnemy: (regen) => log.push(regen ? 'enemyRegen' : 'enemy'),
    checkPlayersPlace: () => log.push('place'),
    battle: () => false,
  };
}

describe('real_regeneration', () => {
  it('ticks the game clock, sleep pool, timers and ONROUND in C order', () => {
    const f = fighter();
    const h = host([f]);
    h.globals.sleepTicks = 0;
    const j = f.jidlo;
    realRegeneration(h);
    expect(f.jidlo).toBe(j - 1);
    expect(h.globals.gameTime).toBe(1);
    expect(h.globals.sleepTicks).toBe(MAX_SLEEP / 30);
    expect(h.log).toEqual(['spell', 'timer1', 'round']);
  });
});

describe('sleep_players', () => {
  it('needs a sleep pool', () => {
    const h = host([fighter()]);
    h.globals.sleepTicks = 0;
    expect(startSleep(h)).toBeNull();
  });

  it('regenerates on the hour and stops when the pool runs out', () => {
    const f = fighter();
    f.kondice = 0;
    const h = host([f]);
    h.globals.sleepTicks = 360 + 1;
    const state = startSleep(h)!;
    expect(sleepStep(h, state)).toBeNull();
    expect(f.kondice).toBe(0);
    expect(sleepStep(h, state)).toBe(0);
    expect(f.kondice).toBe(f.vlastnosti[VLS.VPREG]!);
    expect(state.resume).toBe(true);
    expect(h.globals.gameTime).toBe(1);
    expect(h.log.at(-1)).toBe('timer1');
    expect(sleepStep(h, state)).toBeNull();
    expect(h.log.slice(-4)).toEqual(['enemyRegen', 'place', 'spell', 'timer2']);
    expect(state.resume).toBe(false);
    expect(h.globals.gameTime).toBe(2);
    let steps = 3;
    while (!state.stopped) {
      sleepStep(h, state);
      steps++;
    }
    expect(steps).toBe(362);
    expect(h.globals.gameTime).toBe(361);
    expect(f.jidlo).toBe(maxHlad(f.vlastnosti) - 361 - 1);
    endSleep(h);
    expect(h.log.at(-1)).toBe('end');
  });
});
