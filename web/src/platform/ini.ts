export function iniGetValueBoolean(value: string | null | undefined): number {
  if (value == null) return -1;
  const v = value.toLowerCase();
  if (v === 'true' || v === '1' || v === 'on' || v === 'yes') return 1;
  if (v === 'false' || v === '0' || v === 'off' || v === 'no') return 0;
  return -1;
}

export function iniGetBoolean(value: string | null | undefined, defval: number): number {
  if (value == null) return defval;
  const r = iniGetValueBoolean(value);
  return r >= 0 ? r : defval;
}
