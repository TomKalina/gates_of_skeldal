export const POCET_POSTAV = 6;

export interface GroupMember {
  groupnum: number;
  sektor: number;
  direction: number;
  lives: number;
}

export interface View {
  sector: number;
  dir: number;
}

export function onMap(m: { sektor: number }): boolean {
  return m.sektor >= 0;
}

export function sortGroups(members: readonly GroupMember[], enableSort: boolean): number[] {
  const n = members.length;
  const sort: number[] = [];
  if (!enableSort) {
    for (let i = 0; i < n; i++) sort.push(i);
    return sort;
  }
  for (let i = 0; i < POCET_POSTAV && sort.length < n; i++) {
    for (let j = 0; j < n; j++) if (members[j]!.groupnum === i + 1) sort.push(j);
  }
  let j = 0;
  while (sort.length < n) {
    while (j < n && members[j]!.groupnum) j++;
    if (j >= n) break;
    sort.push(j++);
  }
  return sort;
}

export function zmenSkupinu(members: GroupMember[], p: GroupMember): { curGroup: number; view: View } | null {
  if (p.groupnum === 0 || !onMap(p)) return null;
  const cur = p.groupnum;
  for (const m of members) if (!m.lives && m.groupnum !== cur) m.groupnum = 0;
  return { curGroup: cur, view: { sector: p.sektor, dir: p.direction } };
}

export function addToGroup(members: GroupMember[], num: number, curGroup: number, lodka: boolean): void {
  if (lodka) return;
  const p = members[num];
  if (!p) return;
  if (p.groupnum !== curGroup) p.groupnum = curGroup;
  else if (!p.lives) p.groupnum = 0;
  else {
    const cisla = new Array<boolean>(7).fill(false);
    for (const m of members) cisla[m.groupnum] = true;
    let i = 1;
    while (i < 7 && cisla[i]) i++;
    if (i === 7) return;
    p.groupnum = i;
  }
}

export function chodSPostavama(members: GroupMember[], curGroup: number, view: View, weightDefect: (index: number) => number, mover: number | null = null): void {
  if (mover !== null) {
    const p = members[mover];
    if (p) {
      p.sektor = view.sector;
      p.direction = view.dir;
    }
    return;
  }
  members.forEach((p, i) => {
    if (p.groupnum !== curGroup) return;
    const f = p as GroupMember & { utek?: number; kondice?: number };
    p.sektor = view.sector;
    p.direction = view.dir;
    if (f.utek !== undefined) f.utek = 0;
    if (f.kondice !== undefined) {
      f.kondice -= weightDefect(i);
      if (f.kondice < 0) f.kondice = 0;
    }
  });
}

export function groupAll(members: GroupMember[], curGroup: number, view: View, weightDefect: (index: number) => number): number {
  chodSPostavama(members, curGroup, view, weightDefect);
  let cur = curGroup;
  if (cur !== 1 && !members.some((h) => h.groupnum === 1 && h.sektor !== view.sector)) cur = 1;
  for (const h of members) if (h.lives && h.sektor === view.sector) h.groupnum = cur;
  return cur;
}

export function autoGroup(members: GroupMember[], view: View, curGroup: number): number {
  let t = 1;
  for (const m of members) m.groupnum = 0;
  members.forEach((p, i) => {
    if (p.groupnum || !p.lives) return;
    p.groupnum = t++;
    for (let j = i + 1; j < members.length; j++) {
      const q = members[j]!;
      if (p.sektor === q.sektor && onMap(p) && q.lives) q.groupnum = p.groupnum;
    }
  });
  for (const p of members) if (p.sektor === view.sector && p.direction === view.dir) return p.groupnum;
  return curGroup;
}

export function checkEndGame(members: readonly GroupMember[], curGroup: number): 0 | 1 | 2 {
  let end: 0 | 1 | 2 = 1;
  for (const p of members) {
    if (p.lives && onMap(p)) {
      end = 2;
      if (p.groupnum === curGroup) return 0;
    }
  }
  return end;
}

export function vyberHrace(members: readonly (GroupMember & { actions: number })[], att: number, curGroup: number): number {
  let gr: number;
  if (att > POCET_POSTAV || att < 0) {
    gr = curGroup;
    att = 0xff;
  } else gr = members[att]?.groupnum ?? curGroup;
  let candidate0 = -1;
  let candidate1 = -1;
  let candidate2 = -1;
  for (let i = members.length; i > 0; ) {
    --i;
    const h = members[i]!;
    if (h.lives && onMap(h)) {
      candidate0 = i;
      if (h.groupnum === gr) {
        candidate1 = i;
        if (h.actions) candidate2 = i;
      }
    }
  }
  if (candidate2 >= 0) return candidate2;
  if (candidate1 >= 0) return candidate1;
  if (candidate0 >= 0) return candidate0;
  if (att !== 0xff) return att;
  return 0;
}

export function mrtvaSkupina(members: readonly GroupMember[]): number {
  return members.findIndex((m) => m.groupnum && onMap(m));
}

export function enterMap(members: { groupnum: number; sektor: number; inmap: string }[], curGroup: number, map: string): void {
  for (const m of members) {
    if (m.groupnum === curGroup) m.inmap = map;
    if (m.sektor < 0) m.sektor = -m.sektor;
    if (m.inmap !== map) m.sektor = -m.sektor;
  }
}
