export function patchStringTable(texty: ReadonlyMap<number, string>): Map<number, string> {
  const out = new Map(texty);
  if (!out.get(98)) out.set(98, 'Uložit hru jako');
  if (!out.get(99)) out.set(99, 'CRT Filter (>720p)');
  out.set(144, 'Zrychlit souboje');
  out.set(51, 'Celkově Hudba Efekty  Výšky  Basy Rychlost');
  out.set(0, 'Byl nalezen připojený ovladač\nPro aktivaci ovladače stiskněte kterékoliv tlačítko na ovladači');
  return out;
}
