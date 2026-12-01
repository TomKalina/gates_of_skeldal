import {
  angleAndRadiusFromOffset,
  computeAttributeRanges,
  pearlOffsetFromAngle,
  type AttributeRanges,
} from './attribute-wheel';
import {
  createCharacter,
  createEmptyRoster,
  firstEmptySlot,
  isPartyReady,
  MAX_PARTY_SIZE,
  spendBonusPoint,
  finishGenerator,
  withMember,
  type Character,
  type PartyRoster,
  type PrimaryStat,
} from './party';
import { canvasRectToClientRect, clientToCanvasPoint } from '../platform/canvas-transform';
import { faceThumbnail as sharedFaceThumbnail, imageDataToCanvas } from './portraits';
import { hotspotAt, type HotspotMask } from '../gui/hotspot-mask';
import { drawAlignedText, drawBitmapText, fontColors, rgb555, textWidth, transBar, type BitmapFont, type FontColors } from '../gfx/bitmap-font';
import { drawPartyBar, PARTY_SLOT, type PartyBarMember } from './party-bar';
import { drawMessageBox, messageButtonAt, messageKey, openMessageWin, type MessageBox } from '../gui/message-box';
import type { IndexedImage } from '../gui/primitives';
import { effectShow } from '../gui/effect-show';
import { drawStatsSheet, plusButtonRects } from './chargen-sheet';
import { H_MS_DEFAULT, H_MS_WHO, mouseSetDefault } from '../platform/mouse-cursor';

// chargen.c displays its 8 portraits in this file-index order (poradi[]) —
// see party.ts's PORTRAIT_DISPLAY_ORDER comment for why this isn't 0..7.
const PORTRAIT_DISPLAY_ORDER = [0, 2, 3, 4, 1, 5, 6, 7] as const;

const DESK = { x: 266, y: 17, width: 366, height: 360 };
const ARCH = { x: 4, y: 17, width: 262, height: 360 };
const FACE_GRID = { x: 294, y: 35, step: 40, hitWidth: 27, height: 37 };
const WHEEL_RECT = { x: 344, y: 114, width: 236, height: 243 };
const PEARL_CENTER = { x: 455, y: 234 };
const PANEL = { x: 0, y: 378, width: 640, height: 102 };
// chargen.c's edit_name() calls add_task(16384, type_text_v2,
// postavy[cur_edited].jmeno, 120, 2, 104, ...), but the black field actually
// drawn in the topbar art is a different rect — measured by decoding
// TOPBAR_P.PCX directly and scanning for the black box's exact pixel
// bounds (not estimated from a screenshot): x:[117,226] (width 110),
// spanning the full 16px bar height.
const NAME_INPUT_RECT = { x: 117, y: 0, width: 110, height: 16 };

const BUTTON_HEIGHT = 18;
const BUTTONS_X = 520;
// Labels and stacked order match the real b_texty[0..3] captured from a
// reference screenshot of the original build. The first three buttons sit
// in one stack separated by hairline seams; "Vše znovu" has a visibly wider
// gap above it and its own separate stone frame — a grouping the uniform
// object below doesn't represent. Width keeps the same right-edge margin as
// the old constants since only the left edge, top edge and per-button
// height were directly measurable from the reference.
const BUTTON_WIDTH = 640 - BUTTONS_X - 14;
const BUTTONS = {
  accept: { x: BUTTONS_X, y: 400, width: BUTTON_WIDTH, height: BUTTON_HEIGHT, label: 'Přijmout' },
  start: { x: BUTTONS_X, y: 419, width: BUTTON_WIDTH, height: BUTTON_HEIGHT, label: 'Start hry' },
  erase: { x: BUTTONS_X, y: 438, width: BUTTON_WIDTH, height: BUTTON_HEIGHT, label: 'Vymazat' },
  resetAll: { x: BUTTONS_X, y: 460, width: BUTTON_WIDTH, height: BUTTON_HEIGHT, label: 'Vše znovu' },
} as const;

// chargen.c's go_next_page(): reads CHARGENM.PCX's raw palette index (the
// real per-pixel button mask, see gui/hotspot-mask.ts) at the click position
// relative to this button stack's T_CLK_MAP rect (520,378 -> 639,479), and
// dispatches on the resulting 0-based id — 0=Accept, 1=Start Game, 2=Delete,
// 3=All Again (lang/en/ui.csv:144-147). CHARGENM.PCX decodes to exactly this
// rect's width/height (120x102).
const CHARGENM_RECT = { x: BUTTONS_X, y: 378, width: 120, height: 102 } as const;
const CHARGENM_BUTTON_ORDER = ['accept', 'start', 'erase', 'resetAll'] as const;

// The real screen has exactly one portrait box in the bottom panel — it
// always tracks whichever character is currently being created (selected
// portrait + live name-input value + pending level), never the accepted
// roster. It's flush with the panel's top and the canvas's bottom edge, and
// splits into a portrait/level/bar cell on top and a separate bordered name
// strip below.
const ROSTER_BOX = { x: 53, y: 378, width: 72, height: 102 };
const ROSTER_PORTRAIT_HEIGHT = 86;
const ROSTER_NAME_STRIP_GAP = 2;
// Static vertical bar along the portrait cell's right edge — present even
// with no portrait picked yet, so it's a fixed box decoration, not a
// per-character resource meter (its value/fill-fraction can't be judged
// from the reference screenshots since it always reads full).
const ROSTER_BAR = { x: 113, y: 389, width: 4, height: 75 };

const CHARMIN = 3;
const CHARMAX = 3;
const DEFAULT_ANGLE = 315;
const DEFAULT_RADIUS = 0;

interface StatRow {
  x: number;
  y: number;
  label: string;
  value: string;
  stat?: PrimaryStat;
}

export interface CharacterCreationAssets {
  topbar?: ImageData;
  deskPanel?: ImageData;
  svitek?: ImageData;
  pearl?: ImageData;
  arch?: ImageData;
  bodySprites?: ReadonlyMap<number, ImageData>;
  // CHARGENM.PCX's raw palette-index data (see gui/hotspot-mask.ts) — the
  // real per-pixel button hit-test. Falls back to BUTTONS' rects if missing.
  hotspotMask?: HotspotMask;
  pearlMask?: HotspotMask;
  desk?: ImageData;
  okno?: ImageData;
  faces?: ReadonlyMap<number, ImageData>;
  buttonPanel?: ImageData;
  buttonPanelDisabled?: ImageData;
  fonts?: ChargenFonts;
  texts?: ReadonlyMap<number, string>;
  bold?: BitmapFont;
  wintxtr?: IndexedImage;
}

export interface ChargenFonts {
  tiny: BitmapFont;
  font6: BitmapFont;
  font7: BitmapFont;
  litt: BitmapFont;
  symbols: BitmapFont;
}

const NAME_FIELD = { x: 120, y: 2, width: 105, height: 15 };
const NAME_COLORS = fontColors(rgb555(31, 31, 0));
const TOPBAR_COLORS: FontColors = [0, rgb555(22, 14, 4), rgb555(24, 16, 6), rgb555(25, 17, 7), 0, 0, 0];
const BUTTON_ON_COLORS: FontColors = [0, rgb555(31, 27, 4), rgb555(30, 26, 4), rgb555(29, 25, 4), 0, 0, 0];
const BUTTON_OFF_COLORS: FontColors = [0, rgb555(10, 10, 10), rgb555(10, 10, 10), rgb555(10, 10, 10), 0, 0, 0];
const BUTTON_PANEL = { x: 520, y: 378 };
const BUTTON_DISABLED_ORIGIN = { x: 524, y: 392 };
const BUTTON_ROWS = [
  { y: 0, height: 18 },
  { y: 18, height: 20 },
  { y: 37, height: 20 },
  { y: 55, height: 21 },
];
const CHARGEN_BAR_FILL = { lives: 1, stamina: 0, mana: 0 };
const ERROR_BAR = { y: 362, height: 16, textX: 10, textY: 364 };
const TEXT_NAME_REQUIRED = 'Tvá postava by se měla nějak jmenovat! Napiš její jméno na klávesnici.';
const TEXT_RESET_ALL = 'Opravdu si přeješ vymazat navolené postavy a začít znovu?';
const TEXT_BACK_TO_MENU = 'Opravdu si přeješ vrátit se do úvodní nabídky? Volba "ano" navíc vymaže všechny nadefinované postavy!';

export interface CharacterCreationHandle {
  result: Promise<Character[] | null>;
  dispose(): void;
}

function rectContains(rect: { x: number; y: number; width: number; height: number }, x: number, y: number): boolean {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

// Mirrors chargen.c's go_next_page(): mask-based hit test against the real
// CHARGENM.PCX per-pixel button shapes, falling back to BUTTONS' rects
// (this port's pre-mask approximation) only if that asset failed to load.
function hitTestChargenButtons(mask: HotspotMask | undefined, x: number, y: number): keyof typeof BUTTONS | null {
  if (mask) {
    const hit = hotspotAt(mask, CHARGENM_RECT.x, CHARGENM_RECT.y, x, y);
    return hit === null ? null : (CHARGENM_BUTTON_ORDER[hit] ?? null);
  }
  for (const key of CHARGENM_BUTTON_ORDER) {
    if (rectContains(BUTTONS[key], x, y)) return key;
  }
  return null;
}

// The reference roster box shows a small bust/face crop, not the full-body
// sprite — but no separate bust-portrait asset exists in the archive. See
// portraits.ts: it's really just a fixed region of the desk-panel
// background art (POSTAVY.PCX), same pixels the face grid below uses.
function faceThumbnail(assets: CharacterCreationAssets, portraitIndex: number): HTMLCanvasElement | undefined {
  return sharedFaceThumbnail(assets.deskPanel, portraitIndex);
}

export function redrawSvitekDisables(roster: PartyRoster, bonus: number, delMode: boolean, current: number): number {
  if (bonus !== 0) return current;
  let mode = 7;
  if (roster[CHARMIN - 1]) mode &= ~2;
  if (!roster[CHARMAX - 1]) mode &= ~1;
  if (!delMode) mode &= ~4;
  return mode;
}

export function runCharacterCreation(ctx: CanvasRenderingContext2D, assets: CharacterCreationAssets = {}): CharacterCreationHandle {
  const canvas = ctx.canvas;
  const root = canvas.parentElement;
  if (!root) throw new Error('canvas must be attached to a parent element');

  let roster: PartyRoster = createEmptyRoster();
  let mode: 'select' | 'review' = 'select';
  let selectedPortrait: number | null = null;
  let angleDeg = DEFAULT_ANGLE;
  let radius = DEFAULT_RADIUS;
  let dragging = false;
  let statusText = '';
  let curEdited = 0;
  let bDisables = 0x7;
  let delMode = false;
  let wasEnter = false;
  let saveValues = Array.from({ length: MAX_PARTY_SIZE }, () => ({ angle: 0, radius: 0 }));
  let box: { box: MessageBox; done: (yes: boolean) => void } | null = null;
  let disposed = false;
  const texty = (n: number, fallback = ''): string => assets.texts?.get(n) ?? fallback;

  function edited(): Character | null {
    return mode === 'review' ? (roster[curEdited] ?? null) : null;
  }

  let resolveResult!: (value: Character[] | null) => void;
  const result = new Promise<Character[] | null>((resolve) => {
    resolveResult = resolve;
  });

  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.maxLength = 14;
  nameInput.style.position = 'absolute';
  nameInput.style.font = '11px monospace';
  nameInput.style.padding = '0 2px';
  nameInput.style.background = '#000';
  nameInput.style.color = '#eee84c';
  nameInput.style.border = 'none';
  nameInput.style.caretColor = '#eee84c';
  if (assets.fonts) nameInput.style.opacity = '0';
  root.appendChild(nameInput);

  function currentRanges(): AttributeRanges {
    return computeAttributeRanges(angleDeg, radius);
  }

  function usedPortraitSet(): ReadonlySet<number> {
    const used = new Set<number>();
    for (const member of roster) if (member) used.add(member.portraitIndex);
    if (selectedPortrait !== null) used.add(selectedPortrait);
    return used;
  }

  function positionNameInput(): void {
    const rect = canvasRectToClientRect(canvas, NAME_INPUT_RECT.x, NAME_INPUT_RECT.y, NAME_INPUT_RECT.width, NAME_INPUT_RECT.height);
    nameInput.style.left = `${rect.left}px`;
    nameInput.style.top = `${rect.top}px`;
    nameInput.style.width = `${rect.width}px`;
    nameInput.style.height = `${rect.height}px`;
  }

  // The reference never changes the button frame/border color by state —
  // every button keeps the same carved-stone bezel regardless of which are
  // enabled. The only state indicator is the label text color: gold/brass
  // when the action is available, plain near-black (un-inked carved look)
  // when it isn't.
  function drawButton(rect: { x: number; y: number; width: number; height: number; label: string }, enabled: boolean): void {
    ctx.strokeStyle = '#5a5246';
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.width, rect.height);
    ctx.font = '12px monospace';
    ctx.fillStyle = enabled ? '#f0d750' : '#3e3e3e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rect.label, rect.x + rect.width / 2, rect.y + rect.height / 2);
    ctx.textAlign = 'left';
  }

  function drawTopbar(): void {
    if (assets.topbar) ctx.putImageData(assets.topbar, 0, 0);
    else {
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, canvas.width, 16);
    }
    ctx.font = '12px monospace';
    ctx.fillStyle = '#d9954a';
    ctx.textBaseline = 'top';
    // x positions match zobraz_staty() in chargen.c exactly — the topbar art
    // reserves the region left of x=230 for the "JMÉNO HRDINY" label + name.
    // Always the wheel-roll range format, even once a character is pending
    // review: a reference screenshot taken on the review/svitek page still
    // shows these as ranges, not the pending character's exact rolled
    // stats — those only appear in the parchment stat sheet.
    const ranges = currentRanges();
    const range = (n: number, fallback: string, low: number, high: number): string => {
      const v = [low, high];
      let k = 0;
      return texty(n, fallback).replace(/%d/g, () => String(v[k++] ?? 0));
    };
    const labels: [string, number][] = [
      [range(2, 'SÍLA: %d-%d', ranges.strengthLow, ranges.strengthHigh), 230],
      [range(3, 'U.MAG: %d-%d', ranges.magicLow, ranges.magicHigh), 330],
      [range(4, 'POHYB: %d-%d', ranges.speedLow, ranges.speedHigh), 430],
      [range(5, 'OBRAT: %d-%d', ranges.dexterityLow, ranges.dexterityHigh), 530],
    ];
    const fonts = assets.fonts;
    for (const [text, x] of labels) {
      if (fonts) drawBitmapText(ctx, fonts.tiny, text, x, 2, TOPBAR_COLORS);
      else ctx.fillText(text, x, 2);
    }
    if (fonts) drawNameField(fonts.font6);
  }

  function drawNameField(font: BitmapFont): void {
    ctx.fillStyle = '#000';
    ctx.fillRect(NAME_FIELD.x, NAME_FIELD.y, NAME_FIELD.width, NAME_FIELD.height);
    const text = nameInput.value;
    drawBitmapText(ctx, font, text, NAME_FIELD.x, NAME_FIELD.y, NAME_COLORS);
    const cursor = nameInput.selectionStart ?? text.length;
    drawBitmapText(ctx, font, '_', NAME_FIELD.x + textWidth(font, text.slice(0, cursor)), NAME_FIELD.y + 3, NAME_COLORS);
  }

  function drawPearl(pearl: ImageData, mask: HotspotMask, x: number, y: number): void {
    const under = ctx.getImageData(x, y, mask.width, mask.height);
    for (let i = 0; i < mask.width * mask.height; i++) {
      const index = mask.indices[i]!;
      if (index === 0) continue;
      const at = i * 4;
      if (index < 128) {
        under.data[at] = pearl.data[at]!;
        under.data[at + 1] = pearl.data[at + 1]!;
        under.data[at + 2] = pearl.data[at + 2]!;
      } else {
        for (let c = 0; c < 3; c++) {
          const v = ((under.data[at + c]! >> 3) & 30) >> 1;
          under.data[at + c] = (v << 3) | (v >> 2);
        }
      }
    }
    ctx.putImageData(under, x, y);
  }

  function pearlRect(): { x: number; y: number; width: number; height: number } {
    const width = assets.pearl?.width ?? 12;
    const height = assets.pearl?.height ?? 12;
    const offset = pearlOffsetFromAngle(angleDeg, radius);
    return { x: PEARL_CENTER.x + offset.dx - (width >> 1), y: PEARL_CENTER.y + offset.dy - (height >> 1), width, height };
  }

  function drawSelectPage(): void {
    if (assets.deskPanel) ctx.putImageData(assets.deskPanel, DESK.x, DESK.y);
    else {
      ctx.strokeStyle = '#665';
      ctx.strokeRect(DESK.x, DESK.y, DESK.width, DESK.height);
    }

    const used = usedPortraitSet();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    PORTRAIT_DISPLAY_ORDER.forEach((portrait, slot) => {
      if (used.has(portrait)) {
        ctx.fillRect(FACE_GRID.x + slot * FACE_GRID.step, FACE_GRID.y, FACE_GRID.hitWidth, FACE_GRID.height);
      }
    });
    // No highlight/border is drawn around the selected portrait — the real
    // game leaves every cell looking identical regardless of selection;
    // the choice is communicated by the body sprite in the arch and the
    // roster thumbnail instead.

    const pearlOffset = pearlOffsetFromAngle(angleDeg, radius);
    const pearlX = PEARL_CENTER.x + pearlOffset.dx;
    const pearlY = PEARL_CENTER.y + pearlOffset.dy;
    if (assets.pearl && assets.pearlMask) {
      const rect = pearlRect();
      drawPearl(assets.pearl, assets.pearlMask, rect.x, rect.y);
    } else if (assets.pearl) {
      // drawImage, not putImageData — the pearl's colorkey-punched corners
      // need to composite over the wheel art already drawn, not overwrite it.
      ctx.drawImage(
        imageDataToCanvas(assets.pearl),
        pearlX - Math.floor(assets.pearl.width / 2),
        pearlY - Math.floor(assets.pearl.height / 2),
      );
    } else {
      ctx.fillStyle = '#a9803f';
      ctx.beginPath();
      ctx.arc(pearlX, pearlY, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const LEFT_X = DESK.x + 24;
  const RIGHT_X = DESK.x + 190;
  const LINE_HEIGHT = 12.5;
  const BONUS_BUTTON_SIZE = 11.5;
  // Value text on every row right-aligns into a fixed column this far past
  // the row's label start — matches the measured gap between the label
  // start and the [+] button's left edge on the primary-stat rows.
  const VALUE_COLUMN_OFFSET = 120;

  // Single source of truth for the left column's row positions, so the
  // drawn [+] buttons and their hit-test rects can never drift apart.
  function computeLeftRows(character: Character): StatRow[] {
    const s = character.stats;
    let y = DESK.y + 34;
    const rows: StatRow[] = [
      { x: LEFT_X, y, label: 'Úroveň', value: String(character.level) },
      { x: LEFT_X, y: (y += LINE_HEIGHT), label: 'Zk.', value: String(character.exp) },
      { x: LEFT_X, y: (y += LINE_HEIGHT * 1.5), label: 'Životy', value: `${s.maxHp}/${s.maxHp}` },
      { x: LEFT_X, y: (y += LINE_HEIGHT), label: 'Mana', value: `${s.maxMana}/${s.maxMana}` },
      { x: LEFT_X, y: (y += LINE_HEIGHT), label: 'Kondice', value: `${s.stamina}/${s.stamina}` },
      { x: LEFT_X, y: (y += LINE_HEIGHT * 1.5), label: 'Síla', value: String(s.strength), stat: 'strength' },
      { x: LEFT_X, y: (y += LINE_HEIGHT), label: 'Umění magie', value: String(s.magic), stat: 'magic' },
      { x: LEFT_X, y: (y += LINE_HEIGHT), label: 'Pohyblivost', value: String(s.speed), stat: 'speed' },
      { x: LEFT_X, y: (y += LINE_HEIGHT), label: 'Obratnost', value: String(s.dexterity), stat: 'dexterity' },
      { x: LEFT_X, y: (y += LINE_HEIGHT), label: 'Bonus', value: String(character.bonusPoints) },
    ];
    return rows;
  }

  // Útok/Obrana/Akce line up with Životy/Mana/Kondice on the left (same
  // *2.5 starting offset); "Ochrany:" is its own section heading lining up
  // with Síla (the *1.5 gap before it mirrors the left column's gap before
  // its own Síla row), followed by the 5 elemental resistances.
  function computeRightRows(): StatRow[] {
    let y = DESK.y + 34 + LINE_HEIGHT * 2.5;
    return [
      { x: RIGHT_X, y, label: 'Útok', value: '1-2' },
      { x: RIGHT_X, y: (y += LINE_HEIGHT), label: 'Obrana', value: '1-2' },
      { x: RIGHT_X, y: (y += LINE_HEIGHT), label: 'Akce', value: '0' },
      { x: RIGHT_X, y: (y += LINE_HEIGHT * 1.5), label: 'Ochrany:', value: '' },
      { x: RIGHT_X, y: (y += LINE_HEIGHT), label: 'Oheň', value: '0' },
      { x: RIGHT_X, y: (y += LINE_HEIGHT), label: 'Voda', value: '0' },
      { x: RIGHT_X, y: (y += LINE_HEIGHT), label: 'Země', value: '0' },
      { x: RIGHT_X, y: (y += LINE_HEIGHT), label: 'Vzduch', value: '0' },
      { x: RIGHT_X, y: (y += LINE_HEIGHT), label: 'Mysl', value: '0' },
    ];
  }

  function bonusButtonRect(row: StatRow): { x: number; y: number; width: number; height: number } {
    return { x: row.x + VALUE_COLUMN_OFFSET, y: row.y - 1, width: BONUS_BUTTON_SIZE, height: BONUS_BUTTON_SIZE };
  }

  // Reference stacks Jídlo above Voda as two full-width boxes, not
  // side-by-side — width is approximate (the label/box gap wasn't precisely
  // measurable), sized to comfortably span the right column.
  const GAUGE_WIDTH = 140;
  const GAUGE_HEIGHT = 24;
  const GAUGE_GAP = 6;

  function drawGauge(x: number, y: number, label: string, value: string, fill: string): void {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2a1e12';
    ctx.font = '12px monospace';
    ctx.fillText(label, x, y);
    const boxY = y + LINE_HEIGHT;
    ctx.fillStyle = fill;
    ctx.fillRect(x, boxY, GAUGE_WIDTH, GAUGE_HEIGHT);
    ctx.strokeStyle = '#2a1e12';
    ctx.strokeRect(x + 0.5, boxY + 0.5, GAUGE_WIDTH, GAUGE_HEIGHT);
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(value, x + GAUGE_WIDTH / 2, boxY + GAUGE_HEIGHT / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  // Stat-review page: a parchment sheet (SVITEK.PCX, same slot as the desk
  // panel) with the rolled character's stats and a [+] next to each of the 4
  // primary stats to spend the bonus-point pool. Attack/defense/actions,
  // resistances, weapon-bonuses, and the Jídlo/Voda gauges are the fixed
  // values generuj_postavu always sets for a fresh, unequipped level-1
  // character — not fabricated, just not tracked as per-character state
  // since there's no equipment/game-clock system yet (#13/#14); same for
  // the exp-to-next-level bracket next to "Zk." — no leveling table to
  // compute it from yet.
  function drawReviewPage(character: Character): void {
    if (assets.svitek) ctx.putImageData(assets.svitek, DESK.x, DESK.y);
    if (assets.fonts) {
      drawStatsSheet(ctx, { text: assets.fonts.font7, symbols: assets.fonts.symbols, ...(assets.texts ? { texts: assets.texts } : {}) }, character);
      return;
    }
    if (!assets.svitek) {
      ctx.strokeStyle = '#665';
      ctx.strokeRect(DESK.x, DESK.y, DESK.width, DESK.height);
    }

    const leftRows = computeLeftRows(character);
    const rightRows = computeRightRows();
    // Every row is label-left / value-right-aligned-into-a-fixed-column —
    // none of these use a colon, unlike the "Bonusy zbraní:" heading and
    // weapon list below them.
    const leftValueX = LEFT_X + VALUE_COLUMN_OFFSET - 3;
    const rightValueX = RIGHT_X + VALUE_COLUMN_OFFSET - 3;

    ctx.font = '12px monospace';
    ctx.textBaseline = 'top';
    for (const row of leftRows) {
      // The 4 primary stats get a navy label + bold gold-outlined value;
      // every other row is plain near-black. Font is reset every
      // iteration since drawBonusButton() leaves it changed.
      ctx.font = '12px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = row.stat ? '#000076' : '#2a1e12';
      ctx.fillText(row.label, row.x, row.y);

      if (row.stat) {
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'right';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.strokeText(row.value, leftValueX, row.y);
        ctx.lineWidth = 1;
        ctx.fillStyle = '#f6c844';
        ctx.fillText(row.value, leftValueX, row.y);
        ctx.font = '12px monospace';
        drawBonusButton(bonusButtonRect(row), character.bonusPoints > 0);
      } else {
        ctx.fillStyle = '#2a1e12';
        ctx.textAlign = 'right';
        // "Zk." shares the right column's value slot instead of the left
        // one — its rolled '0' lines up with Akce/Obrana/Útok, not with
        // its own label.
        ctx.fillText(row.value, row.label === 'Zk.' ? rightValueX : leftValueX, row.y);
        if (row.label === 'Zk.') {
          ctx.textAlign = 'left';
          ctx.fillText('[400]', rightValueX + 6, row.y);
        }
      }
    }

    ctx.fillStyle = '#2a1e12';
    for (const row of rightRows) {
      ctx.textAlign = 'left';
      ctx.fillText(row.label, row.x, row.y);
      if (row.value) {
        ctx.textAlign = 'right';
        ctx.fillText(row.value, rightValueX, row.y);
      }
    }
    ctx.textAlign = 'left';

    let y = (leftRows[leftRows.length - 1]?.y ?? DESK.y + 34) + LINE_HEIGHT * 1.5;
    ctx.fillText('Bonusy zbraní:', LEFT_X, y);
    for (const label of ['Meč:', 'Sekera:', 'Kladivo:', 'Hůl:', 'Dýka:', 'Střelné:', 'Specialní:']) {
      y += LINE_HEIGHT;
      ctx.textAlign = 'left';
      ctx.fillText(label, LEFT_X, y);
      ctx.textAlign = 'right';
      ctx.fillText('0', leftValueX, y);
    }
    ctx.textAlign = 'left';

    const foodWaterY = (rightRows[rightRows.length - 1]?.y ?? DESK.y + 34) + LINE_HEIGHT * 1.5;
    drawGauge(RIGHT_X, foodWaterY, 'Jídlo', '61/61', '#938c76');
    drawGauge(RIGHT_X, foodWaterY + LINE_HEIGHT + GAUGE_HEIGHT + GAUGE_GAP, 'Voda', '32/32', '#788b93');
  }

  // Reference button is a constant cream/olive 3D bevel — only the '+'
  // glyph's color signals whether a bonus point is available (gold, same
  // hue as the primary-stat values, vs. plain near-black), mirroring the
  // frame-constant/text-only state model used for the bottom action
  // buttons.
  function drawBonusButton(rect: { x: number; y: number; width: number; height: number }, enabled: boolean): void {
    ctx.fillStyle = '#cbbe8b';
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    const gradient = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height);
    gradient.addColorStop(0, '#b99631');
    gradient.addColorStop(1, '#52522e');
    ctx.fillStyle = gradient;
    ctx.fillRect(rect.x + 1, rect.y + 1, rect.width - 2, rect.height - 2);

    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2 + 1;
    if (enabled) {
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.strokeText('+', cx, cy);
      ctx.lineWidth = 1;
      ctx.fillStyle = '#f6c844';
    } else {
      ctx.fillStyle = '#3e3e3e';
    }
    ctx.fillText('+', cx, cy);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  function bonusButtonRects(character: Character): Partial<Record<PrimaryStat, { x: number; y: number; width: number; height: number }>> {
    if (assets.fonts) return plusButtonRects({ text: assets.fonts.font7, symbols: assets.fonts.symbols, ...(assets.texts ? { texts: assets.texts } : {}) }, character);
    const rects: Partial<Record<PrimaryStat, { x: number; y: number; width: number; height: number }>> = {};
    for (const row of computeLeftRows(character)) {
      if (row.stat) rects[row.stat] = bonusButtonRect(row);
    }
    return rects;
  }

  // The real game has exactly one portrait box in the bottom panel — it
  // always shows whichever character is currently being created (the
  // selected portrait, the live name-input value, and the pending level),
  // never the accepted roster; there's no row of per-slot boxes at all.
  function drawRosterBox(): void {
    const boxX = ROSTER_BOX.x;
    const boxY = ROSTER_BOX.y;

    ctx.strokeStyle = '#555';
    ctx.strokeRect(boxX + 0.5, boxY + 0.5, ROSTER_BOX.width, ROSTER_PORTRAIT_HEIGHT);

    const face = selectedPortrait !== null ? faceThumbnail(assets, selectedPortrait) : undefined;
    if (face) {
      ctx.drawImage(face, boxX, boxY, ROSTER_BOX.width, ROSTER_PORTRAIT_HEIGHT);
    } else {
      ctx.fillStyle = '#000';
      ctx.fillRect(boxX, boxY, ROSTER_BOX.width, ROSTER_PORTRAIT_HEIGHT);
    }

    ctx.fillStyle = '#2c1605';
    ctx.fillRect(ROSTER_BAR.x - 1, ROSTER_BAR.y, ROSTER_BAR.width + 2, ROSTER_BAR.height);
    ctx.fillStyle = '#b05823';
    ctx.fillRect(ROSTER_BAR.x, ROSTER_BAR.y, ROSTER_BAR.width, ROSTER_BAR.height);

    // Level number, bottom-left of the portrait cell — shown as '1' even
    // before a character has been rolled.
    ctx.fillStyle = '#eee';
    ctx.font = '11px monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(String(edited()?.level ?? 1), boxX + 3, boxY + ROSTER_PORTRAIT_HEIGHT - 11);

    // Name strip: a separate bordered sub-panel below the portrait, not
    // overlaid on it.
    const stripY = boxY + ROSTER_PORTRAIT_HEIGHT + ROSTER_NAME_STRIP_GAP;
    const stripHeight = ROSTER_BOX.height - ROSTER_PORTRAIT_HEIGHT - ROSTER_NAME_STRIP_GAP;
    ctx.fillStyle = '#322d26';
    ctx.fillRect(boxX, stripY, ROSTER_BOX.width, stripHeight);
    ctx.strokeStyle = '#555';
    ctx.strokeRect(boxX + 0.5, stripY + 0.5, ROSTER_BOX.width, stripHeight);
    ctx.fillStyle = '#ccc';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(nameInput.value.slice(0, 10), boxX + ROSTER_BOX.width / 2, stripY + 2);
    ctx.textAlign = 'left';
  }

  function draw(): void {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // The arch is always the background here — the reference always shows
    // the character standing inside it. putImageData() can't be used for
    // the body sprite on top: it overwrites pixels wholesale rather than
    // alpha-compositing, so its colorkey-punched transparent surround would
    // blot out the arch instead of revealing it. drawImage() (via the same
    // canvas cache the roster thumbnail uses) composites correctly.
    if (assets.arch) ctx.putImageData(assets.arch, ARCH.x, ARCH.y);
    else {
      ctx.strokeStyle = '#665';
      ctx.strokeRect(ARCH.x, ARCH.y, ARCH.width, ARCH.height);
    }

    const shown = mode === 'review' ? (edited()?.portraitIndex ?? null) : selectedPortrait;
    const bodySprite = shown !== null ? assets.bodySprites?.get(shown) : undefined;
    if (bodySprite) {
      ctx.drawImage(imageDataToCanvas(bodySprite), 70, 328 - bodySprite.height);
    }

    const sheet = edited();
    if (mode === 'select') drawSelectPage();
    else if (sheet) drawReviewPage(sheet);

    drawTopbar();

    if (assets.desk && assets.okno) {
      drawPartyBar(ctx, { desk: assets.desk, okno: assets.okno, faces: assets.faces, nameFont: assets.fonts?.litt }, partyBarMembers());
    } else {
    ctx.fillStyle = '#111';
    ctx.fillRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height);
    drawRosterBox();
    }

    if (statusText && assets.fonts) {
      transBar(ctx, 0, ERROR_BAR.y, canvas.width, ERROR_BAR.height, 0);
      drawBitmapText(ctx, assets.fonts.font6, statusText, ERROR_BAR.textX, ERROR_BAR.textY, NAME_COLORS);
    } else if (statusText) {
      ctx.fillStyle = '#ff8080';
      ctx.font = '12px monospace';
      ctx.fillText(statusText, ROSTER_BOX.x + ROSTER_BOX.width + 10, PANEL.y + PANEL.height - 14);
    }

    // In select mode, Přijmout only reads gold once its inputs are complete
    // (name + portrait). In review mode it's always gold: clicking it there
    // is the only way to commit the rolled character and continue to the
    // next one, so it must never look disabled — a real user reported
    // getting stuck here because the button read as inert right when they
    // needed to click it. (One reference screenshot happens to show it gray
    // in review mode, but that shouldn't take priority over the flow
    // actually being usable in this port's interaction model.)
    const canAccept = !(bDisables & 1);
    const canStart = !(bDisables & 2);
    // Same affordance issue as Přijmout above: eraseCurrent() only ever
    // does anything in review mode (discards the current roll, back to
    // select), so it must read as clickable there too.
    const canErase = !(bDisables & 4);
    drawButtons([canAccept, canStart, canErase, true]);
    if (box && assets.bold) drawMessageBox(ctx, box.box, { font: assets.bold, ...(assets.wintxtr ? { texture: assets.wintxtr } : {}) });

    // The reference keeps the typed name visible in the topbar on the
    // review/stat-sheet page too (e.g. "Sir Rogen_") — it's never hidden.
    positionNameInput();
  }

  function barSlots(): number[] {
    const slots: number[] = [];
    for (let i = 0; i < roster.length; i++) if (roster[i] || (mode === 'select' && i === curEdited)) slots.push(i);
    return slots;
  }

  function partyBarMembers(): PartyBarMember[] {
    return barSlots().map((i) => {
      const m = roster[i];
      if (m && !(mode === 'select' && i === curEdited)) return { name: m.name, portraitIndex: m.portraitIndex, group: 1, fill: CHARGEN_BAR_FILL };
      return { name: nameInput.value, portraitIndex: selectedPortrait ?? -1, group: 1, fill: CHARGEN_BAR_FILL };
    });
  }

  function drawButtons(enabled: readonly boolean[]): void {
    const panel = assets.buttonPanel;
    const font = assets.fonts?.tiny;
    if (!panel || !font) {
      CHARGENM_BUTTON_ORDER.forEach((key, i) => drawButton(BUTTONS[key], enabled[i]!));
      return;
    }
    ctx.drawImage(imageDataToCanvas(panel), BUTTON_PANEL.x, BUTTON_PANEL.y);
    CHARGENM_BUTTON_ORDER.forEach((key, i) => {
      const row = BUTTON_ROWS[i]!;
      const on = enabled[i]!;
      if (!on && assets.buttonPanelDisabled) {
        const source = imageDataToCanvas(assets.buttonPanelDisabled);
        ctx.drawImage(source, 0, row.y, source.width, row.height, BUTTON_DISABLED_ORIGIN.x, BUTTON_DISABLED_ORIGIN.y + row.y, source.width, row.height);
      }
      drawAlignedText(ctx, font, texty(170 + i, BUTTONS[key].label), BUTTON_PANEL.x + 50, BUTTON_PANEL.y + 27 + i * 19, 1, 2, on ? BUTTON_ON_COLORS : BUTTON_OFF_COLORS);
    });
  }

  function selectPortraitAtSlot(slot: number): void {
    if (mode !== 'select') return;
    const portrait = PORTRAIT_DISPLAY_ORDER[slot];
    if (portrait === undefined) return;
    if (usedPortraitSet().has(portrait)) return;
    selectedPortrait = portrait;
    bDisables = 0x6;
    if (!wasEnter) nameInput.value = texty(160 + slot);
    statusText = '';
    nameInput.focus();
    draw();
  }

  function enterPage1(): void {
    mode = 'select';
    angleDeg = saveValues[curEdited]!.angle;
    radius = saveValues[curEdited]!.radius;
    selectedPortrait = null;
    nameInput.value = '';
    bDisables = 0x7;
    wasEnter = false;
    draw();
  }

  function svitekDisables(): void {
    const m = edited();
    if (m) bDisables = redrawSvitekDisables(roster, m.bonusPoints, delMode, bDisables);
  }

  function redrawSvitek(): void {
    svitekDisables();
    draw();
  }

  function rollPendingCharacter(): void {
    if (selectedPortrait === null) return;
    saveValues[curEdited] = { angle: angleDeg, radius };
    statusText = '';
    roster = withMember(roster, curEdited, createCharacter(nameInput.value, selectedPortrait, currentRanges()));
    mode = 'review';
    bDisables = 0x7;
    redrawSvitek();
  }

  function validateEdited(): boolean {
    const m = roster[curEdited];
    statusText = m && m.name !== '' ? '' : texty(111, TEXT_NAME_REQUIRED);
    return statusText === '';
  }

  function acceptPendingCharacter(): void {
    delMode = false;
    mouseSetDefault(H_MS_DEFAULT);
    if (!validateEdited()) {
      redrawSvitek();
      return;
    }
    curEdited = firstEmptySlot(roster);
    enterPage1();
  }

  function eraseCurrent(): void {
    delMode = true;
    mouseSetDefault(H_MS_WHO);
    bDisables |= 0x4;
    redrawSvitek();
  }

  function resetAll(): void {
    confirm(texty(116, TEXT_RESET_ALL), (yes) => {
      if (!yes) return;
      roster = createEmptyRoster();
      saveValues = Array.from({ length: MAX_PARTY_SIZE }, () => ({ angle: 0, radius: 0 }));
      curEdited = 0;
      delMode = false;
      mouseSetDefault(H_MS_DEFAULT);
      statusText = '';
      enterPage1();
    });
  }

  function startGame(): void {
    delMode = false;
    mouseSetDefault(H_MS_DEFAULT);
    if (!validateEdited() || !isPartyReady(roster)) {
      redrawSvitek();
      return;
    }
    const members = finishGenerator(roster.filter((m): m is Character => m !== null));
    dispose();
    resolveResult(members);
  }

  function cancel(): void {
    if (delMode) {
      delMode = false;
      mouseSetDefault(H_MS_DEFAULT);
      bDisables &= ~0x4;
      redrawSvitek();
      return;
    }
    confirm(texty(113, TEXT_BACK_TO_MENU), (yes) => {
      if (!yes) return;
      dispose();
      resolveResult(null);
    });
  }

  function confirm(text: string, done: (yes: boolean) => void): void {
    if (!assets.bold) {
      done(window.confirm(text));
      return;
    }
    box = { box: openMessageWin(assets.bold, [text, texty(114, 'Ano'), texty(115, 'Ne')], texty(118, 'AN'), 0, 1), done };
    draw();
  }

  function closeBox(id: number): void {
    const b = box;
    if (!b) return;
    box = null;
    draw();
    b.done(id === 0);
  }

  function viewAnother(x: number): void {
    if (!assets.okno || !(~bDisables & 0x3)) return;
    const slot = barSlots()[Math.floor((x - PARTY_SLOT.firstX) / assets.okno.width)];
    const member = slot === undefined ? null : roster[slot];
    if (slot === undefined || !member) return;
    curEdited = slot;
    nameInput.value = member.name;
    draw();
    if (!delMode) return;
    confirm(texty(117, 'Opravdu si přeješ vymazat vybranou postavu?'), (yes) => {
      if (!yes) return;
      delMode = false;
      mouseSetDefault(H_MS_DEFAULT);
      roster = withMember(roster, slot, null);
      statusText = '';
      curEdited = firstEmptySlot(roster);
      enterPage1();
    });
  }

  function onMouseDown(e: MouseEvent): void {
    const { x, y } = clientToCanvasPoint(canvas, e.clientX, e.clientY);
    if (box) {
      if (e.button === 2) closeBox(box.box.canc);
      else if (e.button === 0) {
        box.box.pressed = messageButtonAt(box.box, x, y);
        draw();
      }
      return;
    }
    if (e.button === 2) {
      cancel();
      return;
    }
    if (e.button !== 0) return;

    const sheet = edited();
    if (sheet) {
      const rects = bonusButtonRects(sheet);
      for (const [stat, rect] of Object.entries(rects) as [PrimaryStat, { x: number; y: number; width: number; height: number }][]) {
        if (rectContains(rect, x, y)) {
          roster = withMember(roster, curEdited, spendBonusPoint(sheet, stat));
          redrawSvitek();
          return;
        }
      }
    }

    if (mode === 'select') {
      if (assets.pearlMask ? insidePearl(x, y) : rectContains(WHEEL_RECT, x, y)) {
        dragging = true;
        updateWheelFromPoint(x, y);
        return;
      }
      if (y >= FACE_GRID.y && y < FACE_GRID.y + FACE_GRID.height && x >= FACE_GRID.x) {
        const slot = Math.floor((x - FACE_GRID.x) / FACE_GRID.step);
        const withinCol = (x - FACE_GRID.x) % FACE_GRID.step;
        if (withinCol <= FACE_GRID.hitWidth) selectPortraitAtSlot(slot);
        return;
      }
    } else if (y >= PARTY_SLOT.y && x >= PARTY_SLOT.firstX && x <= 497) {
      viewAnother(x);
      return;
    }

    const button = hitTestChargenButtons(assets.hotspotMask, x, y);
    if (button === null || bDisables & (1 << CHARGENM_BUTTON_ORDER.indexOf(button))) return;
    if (button === 'accept') {
      if (mode === 'select') rollPendingCharacter();
      else acceptPendingCharacter();
    } else if (button === 'start') startGame();
    else if (button === 'erase') eraseCurrent();
    else if (button === 'resetAll') resetAll();
  }

  function insidePearl(x: number, y: number): boolean {
    const rect = pearlRect();
    return x >= rect.x && y >= rect.y && x <= rect.x + rect.width && y <= rect.y + rect.height;
  }

  function updateWheelFromPoint(x: number, y: number): void {
    const { angleDeg: a, radius: r } = angleAndRadiusFromOffset(x - PEARL_CENTER.x, y - PEARL_CENTER.y);
    angleDeg = a;
    radius = r;
    draw();
  }

  function onMouseMove(e: MouseEvent): void {
    if (!dragging) return;
    const { x, y } = clientToCanvasPoint(canvas, e.clientX, e.clientY);
    updateWheelFromPoint(x, y);
  }

  function onMouseUp(e: MouseEvent): void {
    dragging = false;
    if (!box || e.button !== 0) return;
    const { x, y } = clientToCanvasPoint(canvas, e.clientX, e.clientY);
    const id = messageButtonAt(box.box, x, y);
    if (id !== null && id === box.box.pressed) closeBox(id);
    else {
      box.box.pressed = null;
      draw();
    }
  }

  function onKeydown(e: KeyboardEvent): void {
    if (box) {
      const id = messageKey(box.box, e.key);
      if (id !== null) {
        e.preventDefault();
        closeBox(id);
      }
      return;
    }
    if (e.code === 'Escape') cancel();
    else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && mode === 'select') {
      wasEnter = true;
      draw();
    }
  }

  function onContextMenu(e: MouseEvent): void {
    e.preventDefault();
  }

  function onWindowResize(): void {
    positionNameInput();
  }

  function dispose(): void {
    disposed = true;
    canvas.removeEventListener('contextmenu', onContextMenu);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('keydown', onKeydown);
    window.removeEventListener('resize', onWindowResize);
    nameInput.remove();
  }

  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('keydown', onKeydown);
  window.addEventListener('resize', onWindowResize);
  nameInput.addEventListener('input', () => {
    const m = edited();
    if (m) roster = withMember(roster, curEdited, { ...m, name: nameInput.value });
    draw();
  });
  nameInput.addEventListener('keyup', () => draw());
  const before = ctx.getImageData(0, 0, canvas.width, canvas.height);
  draw();
  const first = ctx.getImageData(0, 0, canvas.width, canvas.height);
  ctx.putImageData(before, 0, 0);
  void effectShow(ctx, first).then(() => {
    if (!disposed) draw();
  });

  return { result, dispose };
}
