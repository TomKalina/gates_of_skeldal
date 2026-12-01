import { describe, expect, it } from 'vitest';
import { blockBack, blockNext, haggleResult, loadSavedShops, parseShops, rebuildKeepersItems, rerollShop, saveShops, shopPriceSuffix, SHP_AUTOADD, SHP_BUY, SHP_SELL, SHP_SPECIAL, smlouvatNakup, smlouvatProdej, TPRODUCT_SIZE, TSHOP_SIZE, type Shop } from './shops';

function shopOf(products: { item: number; cena: number; flags: number; pocet: number; max: number }[], koef = 10, spec = 0, keeper: number[] = [0x4b, 0x6f, 0x87]): Shop {
  const buf = new ArrayBuffer(4 + TSHOP_SIZE + products.length * TPRODUCT_SIZE);
  const v = new DataView(buf);
  const b = new Uint8Array(buf);
  v.setInt32(0, 1, true);
  b.set(keeper, 4);
  v.setInt32(4 + 29, koef, true);
  v.setInt32(4 + 33, products.length, true);
  v.setInt32(4 + 37, 1, true);
  v.setInt32(4 + 41, products.length, true);
  v.setInt16(4 + 45, spec, true);
  let o = 4 + TSHOP_SIZE;
  for (const p of products) {
    v.setInt16(o, p.item, true);
    v.setInt32(o + 2, p.cena, true);
    v.setInt16(o + 6, p.flags, true);
    v.setInt32(o + 8, p.pocet, true);
    v.setInt32(o + 12, p.max, true);
    o += TPRODUCT_SIZE;
  }
  return parseShops(buf)[0]!;
}

const sell = (item: number, pocet = 1) => ({ item, cena: 100, flags: SHP_SELL | SHP_BUY, pocet, max: 5 });

describe('shop keeper list', () => {
  it('decodes the keeper name from Kamenicky', () => {
    expect(shopOf([]).keeper).toBe('Koč');
  });

  it('fills eight slots and pulls the window back when the tail is short', () => {
    const shop = shopOf([sell(1), sell(2, 0), ...Array.from({ length: 10 }, (_, i) => sell(10 + i))]);
    const r = rebuildKeepersItems(shop, 0);
    expect(r.map).toEqual([2, 11, 12, 13, 14, 15, 16, 17]);
    expect(r.pos).toEqual([0, 2, 3, 4, 5, 6, 7, 8]);
    const next = blockNext(shop, 0);
    expect(next).toBe(9);
    const back = rebuildKeepersItems(shop, next);
    expect(back.topItem).toBe(4);
    expect(back.map[7]).toBe(20);
    expect(blockBack(shop, 9)).toBe(1);
    expect(blockBack(shop, 5)).toBe(0);
  });

  it('restocks autoadd goods, clears unsold and rolls specials', () => {
    const shop = shopOf([
      { item: 1, cena: 10, flags: SHP_SELL | SHP_AUTOADD, pocet: 2, max: 3 },
      { item: 2, cena: 10, flags: SHP_SELL | SHP_AUTOADD, pocet: 3, max: 3 },
      { item: 3, cena: 10, flags: SHP_BUY, pocet: 4, max: 9 },
      { item: 4, cena: 10, flags: SHP_SELL | SHP_SPECIAL, pocet: 1, max: 4 },
      { item: 5, cena: 10, flags: SHP_SELL | SHP_SPECIAL, pocet: 1, max: 4 },
    ], 10, 1);
    const rolls: number[] = [];
    rerollShop(shop, (n) => {
      rolls.push(n);
      return n - 1;
    });
    expect(shop.state.map((s) => s.count)).toEqual([3, 3, 0, 0, 4]);
    expect(rolls).toEqual([2, 4]);
  });

  it('shows the buy price suffix only for priced goods', () => {
    const shop = shopOf([sell(4), { item: 5, cena: 0, flags: SHP_BUY, pocet: 0, max: 0 }], 25);
    expect(shopPriceSuffix(shop, 5)).toBe(75);
    expect(shopPriceSuffix(shop, 6)).toBeNull();
    expect(shopPriceSuffix(null, 5)).toBeNull();
  });

  it('saves counts and haggle prices', () => {
    const shop = shopOf([sell(1, 2), sell(2, 3)]);
    shop.state[1]!.previousPrice = 77;
    const saved = saveShops([shop]);
    expect(saved).toEqual([2, 0, 3, 77]);
    const copy = shopOf([sell(1, 0), sell(2, 0)]);
    loadSavedShops([copy], saved);
    expect(copy.state).toEqual([{ count: 2, previousPrice: 0 }, { count: 3, previousPrice: 77 }]);
    loadSavedShops([copy], [1, 2]);
    expect(copy.state[0]!.count).toBe(2);
  });
});

describe('haggling', () => {
  it('judges a buyer offer like smlouvat_nakup', () => {
    const r = (n: number) => (n ? 50 : 0);
    expect(smlouvatNakup(110, 0, 0, 100, 3, r)).toBe(1);
    expect(smlouvatNakup(110, 100, 0, 100, 1, r)).toBe(6);
    expect(smlouvatNakup(110, 120, 0, 100, 3, r)).toBe(0);
    expect(smlouvatNakup(110, 90, 0, 100, 3, r)).toBe(1);
    expect(smlouvatNakup(110, 104, 0, 100, 3, r)).toBe(4);
    expect(smlouvatNakup(110, 108, 0, 100, 3, r)).toBe(0);
  });

  it('judges a seller offer like smlouvat_prodej', () => {
    const r = () => 50;
    expect(smlouvatProdej(90, 80, 0, 100, 2, r)).toBe(0);
    expect(smlouvatProdej(90, 95, 0, 100, 2, r)).toBe(4);
    expect(smlouvatProdej(90, 99, 0, 100, 2, r)).toBe(5);
    expect(smlouvatProdej(90, 99, 98, 100, 2, r)).toBe(5);
  });

  it('turns the typed offer into a price or a keeper remark', () => {
    const texty = (n: number) => `T${n}`;
    const args = { cena: 110, puvod: 100, pocet: 3, posledni: 0, money: 105, mode: 1 };
    expect(haggleResult(null, args, texty, () => 0)).toEqual({ canceled: true, message: null, hprice: 0, noMoney: false });
    expect(haggleResult('', args, texty, () => 0).message).toBe('T240');
    expect(haggleResult('abc', args, texty, () => 0).message).toBe('T237');
    expect(haggleResult('200', args, texty, () => 0)).toEqual({ canceled: true, message: null, hprice: 0, noMoney: true });
    expect(haggleResult('104', args, texty, () => 99)).toEqual({ canceled: false, message: 'T254', hprice: 104, noMoney: false });
    expect(haggleResult('104', args, texty, (n) => (n === 100 ? 10 : 0))).toEqual({ canceled: false, message: null, hprice: 104, noMoney: false });
  });
});
