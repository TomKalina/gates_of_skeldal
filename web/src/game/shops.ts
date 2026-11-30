import { kamenickyToUnicode } from "../formats/enc-file";

export const SHP_SELL = 0x1;
export const SHP_BUY = 0x2;
export const SHP_AUTOADD = 0x4;
export const SHP_SPECIAL = 0x8;
export const SHP_NOEDIT = 0x40;
export const SHP_TYPE = 0x80;

export const TSHOP_SIZE = 51;
export const TPRODUCT_SIZE = 16;

export interface Product {
  item: number;
  cena: number;
  tradeFlags: number;
  pocet: number;
  maxPocet: number;
}

export interface ProductState {
  count: number;
  previousPrice: number;
}

export interface Shop {
  keeper: string;
  picture: string;
  koef: number;
  products: number;
  shopId: number;
  listSize: number;
  specMax: number;
  list: Product[];
  state: ProductState[];
}

function readCString(bytes: Uint8Array, offset: number, length: number): string {
  let end = offset;
  while (end < offset + length && bytes[end] !== 0) end++;
  return kamenickyToUnicode(bytes.subarray(offset, end));
}

export function parseShops(buffer: ArrayBuffer, names?: ReadonlyMap<number, string>): Shop[] {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let off = 0;
  const maxShops = view.getInt32(off, true);
  off += 4;
  const shops: Shop[] = [];
  for (let i = 0; i < maxShops; i++) {
    let keeper = readCString(bytes, off, 16);
    const picture = readCString(bytes, off + 16, 13);
    const koef = view.getInt32(off + 29, true);
    const products = view.getInt32(off + 33, true);
    const shopId = view.getInt32(off + 37, true);
    const listSize = view.getInt32(off + 41, true);
    const specMax = view.getInt16(off + 45, true);
    off += TSHOP_SIZE;
    const name = names?.get(shopId);
    if (name !== undefined) keeper = name.slice(0, 15);
    const list: Product[] = [];
    const state: ProductState[] = [];
    for (let j = 0; j < products; j++) {
      const p: Product = {
        item: view.getInt16(off, true),
        cena: view.getInt32(off + 2, true),
        tradeFlags: view.getInt16(off + 6, true),
        pocet: view.getInt32(off + 8, true),
        maxPocet: view.getInt32(off + 12, true),
      };
      off += TPRODUCT_SIZE;
      list.push(p);
      state.push({ count: p.pocet & 0xffff, previousPrice: 0 });
    }
    shops.push({ keeper, picture, koef, products, shopId, listSize, specMax, list, state });
  }
  return shops;
}

function cdiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

export function makeOffer(shop: Shop, item: number): number {
  const i = item - 1;
  for (let j = 0; j < shop.listSize; j++) {
    const p = shop.list[j];
    if (p && p.item === i && p.tradeFlags & SHP_BUY) return p.cena - cdiv(p.cena * shop.koef, 100);
  }
  return 0;
}

export function getSellPrice(shop: Shop, item: number): number {
  const i = item - 1;
  for (let j = 0; j < shop.listSize; j++) {
    const p = shop.list[j];
    const s = shop.state[j];
    if (p && s && p.item === i && p.tradeFlags & SHP_SELL && s.count > 0) return p.cena + cdiv(p.cena * shop.koef, 100);
  }
  return 0;
}

export function findSellProduct(shop: Shop, item: number): Product | null {
  const i = item - 1;
  for (let j = 0; j < shop.listSize; j++) {
    const p = shop.list[j];
    if (p && p.item === i) return p;
  }
  return null;
}

function adjustCount(shop: Shop, item: number, delta: number): void {
  const i = item - 1;
  for (let j = 0; j < shop.listSize; j++) {
    const p = shop.list[j];
    const s = shop.state[j];
    if (p && s && p.item === i) {
      s.count = (s.count + delta) & 0xffff;
      return;
    }
  }
}

export function sellItem(shop: Shop, item: number): void {
  adjustCount(shop, item, -1);
}

export function buyItem(shop: Shop, item: number): void {
  adjustCount(shop, item, 1);
}

export const SHOP_SLOTS = 8;

export interface KeeperItems {
  topItem: number;
  map: number[];
  pos: number[];
}

export function rebuildKeepersItems(shop: Shop, topItem: number): KeeperItems {
  let map: number[];
  let pos: number[];
  let c: boolean;
  do {
    map = new Array<number>(SHOP_SLOTS).fill(0);
    pos = new Array<number>(SHOP_SLOTS).fill(0);
    let remain = shop.listSize - topItem;
    let p = topItem;
    let i = 0;
    for (; i < SHOP_SLOTS && remain > 0; remain--, p++) {
      const pr = shop.list[p];
      if (pr && pr.tradeFlags & SHP_SELL && shop.state[p]!.count) {
        pos[i] = p;
        map[i++] = pr.item + 1;
      }
    }
    c = i < SHOP_SLOTS && topItem !== 0;
    if (c) topItem--;
  } while (c);
  return { topItem, map, pos };
}

function available(shop: Shop, j: number): boolean {
  const pr = shop.list[j];
  return !!pr && shop.state[j]!.count !== 0 && (pr.tradeFlags & SHP_SELL) !== 0;
}

export function blockNext(shop: Shop, topItem: number): number {
  let remain = shop.listSize - topItem;
  if (remain < SHOP_SLOTS) return topItem;
  let j = topItem;
  let i = 0;
  for (; i < SHOP_SLOTS && remain > 0; j++, remain--) if (available(shop, j)) i++;
  if (i !== SHOP_SLOTS || !remain) return topItem;
  return j;
}

export function blockBack(shop: Shop, topItem: number): number {
  if (topItem < SHOP_SLOTS) return 0;
  let j = topItem;
  let i = 0;
  for (; i < SHOP_SLOTS && j > 0; j--) if (available(shop, j)) i++;
  return i === SHOP_SLOTS ? j : 0;
}

export function rerollShop(shop: Shop, rnd: (max: number) => number): void {
  let pocSpec = 0;
  for (let i = 0; i < shop.listSize; i++) {
    const pr = shop.list[i]!;
    const st = shop.state[i]!;
    if (pr.tradeFlags & SHP_AUTOADD) st.count = (st.count + 1) & 0xffff;
    if ((pr.tradeFlags & SHP_SELL) === 0) st.count = 0;
    if (st.count > pr.maxPocet) st.count = pr.maxPocet & 0xffff;
    if (pr.tradeFlags & SHP_SPECIAL) {
      pocSpec++;
      st.count = 0;
    }
  }
  for (let k = 0; k < shop.specMax; k++) {
    let i = 0;
    const r = rnd(pocSpec) + 1;
    let j = 0;
    for (; i < r && j < shop.listSize; j++) if (shop.list[j]!.tradeFlags & SHP_SPECIAL) i++;
    if (i < r) continue;
    j--;
    const maxp = shop.list[j]!.maxPocet;
    shop.state[j]!.count = maxp ? (rnd(maxp) + 1) & 0xffff : 0;
  }
}

export function rerollAllShops(shops: readonly Shop[], rnd: (max: number) => number): void {
  for (const shop of shops) rerollShop(shop, rnd);
}

export function productIndex(shop: Shop, item: number): number {
  const i = item - 1;
  for (let j = 0; j < shop.listSize; j++) if (shop.list[j]?.item === i) return j;
  return -1;
}

export function shopPriceSuffix(shop: Shop | null, item: number): number | null {
  if (!shop) return null;
  for (let j = 0; j < shop.listSize; j++) {
    const p = shop.list[j]!;
    if (p.item === item - 1 && p.cena) return p.cena - cdiv(shop.koef * p.cena, 100);
  }
  return null;
}

export function keeperPrice(shop: Shop, pos: number): number {
  const cena = shop.list[pos]?.cena ?? 0;
  return cena + cdiv(shop.koef * cena, 100);
}

export function smlouvatNakup(cena: number, ponuka: number, posledni: number, puvod: number, pocet: number, rnd: (max: number) => number): number {
  const min = cena - cdiv((cena - puvod) * 2 * (pocet - 1), pocet + 1);
  const dOk = posledni < min ? cena - min : cena - cdiv(min + posledni, 2);
  const pOk = cdiv((ponuka - min) * 100, dOk + 1);
  const rOk = rnd(100);
  if (ponuka === 0) return 1;
  if (pocet === 1 && ponuka < cena) return 6;
  if (ponuka >= cena) return 0;
  if (ponuka <= posledni || ponuka < min) return 1;
  if (pOk > rOk) return 0;
  if (pOk > 75) return 2;
  if (pOk > 50) return 3;
  if (pOk > 25) return 4;
  return 5;
}

export function smlouvatProdej(cena: number, ponuka: number, posledni: number, puvod: number, pocet: number, rnd: (max: number) => number): number {
  const min = cena + cdiv((puvod - cena) * 2, pocet);
  const dOk = posledni === 0 ? min - cena : cdiv(min + posledni, 2) - cena;
  const pOk = cdiv((min - ponuka) * 100, dOk + 1);
  const rOk = rnd(100);
  if (ponuka === 0) return 0;
  if (ponuka <= cena) return 0;
  if (ponuka <= min && (posledni === 0 || ponuka < posledni)) {
    if (pOk > rOk) return 0;
  }
  if (pOk > 75) return 2;
  if (pOk > 50) return 3;
  if (pOk > 25) return 4;
  return 5;
}

export interface HaggleResult {
  canceled: boolean;
  message: string | null;
  hprice: number;
  noMoney: boolean;
}

export function haggleResult(
  input: string | null,
  args: { cena: number; puvod: number; pocet: number; posledni: number; money: number; mode: number },
  texty: (n: number) => string,
  rnd: (max: number) => number,
): HaggleResult {
  const res: HaggleResult = { canceled: true, message: null, hprice: args.posledni, noMoney: false };
  if (input === null) return res;
  res.canceled = false;
  if (input === '') {
    res.message = texty(240);
    return res;
  }
  const m = /^\s*([+-]?\d+)/.exec(input);
  if (!m) {
    res.message = texty(237);
    return res;
  }
  const ponuka = Number(m[1]) | 0;
  if (ponuka > args.money && args.mode === 1) {
    res.canceled = true;
    res.noMoney = true;
    return res;
  }
  const temp1 = args.mode ? smlouvatNakup(args.cena, ponuka, args.posledni, args.puvod, args.pocet, rnd) : smlouvatProdej(args.cena, ponuka, args.posledni, args.puvod, args.pocet + 1, rnd);
  res.hprice = ponuka;
  if (temp1) res.message = rnd(100) < 50 ? texty(230 + temp1) : texty(250 + temp1);
  return res;
}

export function saveShops(shops: readonly Shop[]): number[] {
  const out: number[] = [];
  for (const shop of shops) for (const st of shop.state) out.push(st.count, st.previousPrice);
  return out;
}

export function loadSavedShops(shops: readonly Shop[], saved: readonly number[] | undefined): void {
  if (!saved) return;
  const states = shops.flatMap((s) => s.state);
  if (saved.length !== states.length * 2) return;
  states.forEach((st, i) => {
    st.count = saved[i * 2]! & 0xffff;
    st.previousPrice = saved[i * 2 + 1]! & 0xffff;
  });
}
