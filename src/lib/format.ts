// Number formatting used across the site (pt-BR, uppercase units).

const oneDecimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const DASH = '—';

export function meters(v: number | null, sep = ' '): string {
  return v == null ? DASH : `${oneDecimal.format(v)}${sep}M`;
}

export function seconds(v: number | null, sep = ' '): string {
  return v == null ? DASH : `${Math.round(v)}${sep}S`;
}

export function kmh(v: number | null): string {
  return v == null ? DASH : `${Math.round(v)} KM/H`;
}

// Portuguese compass points (L = leste/east, O = oeste/west)
const COMPASS = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

function octant(deg: number): number {
  return Math.round((((deg % 360) + 360) % 360) / 45) % 8;
}

/** Where the wind/swell is coming FROM. */
export function compass(deg: number | null): string {
  return deg == null ? '' : COMPASS[octant(deg)];
}

/** Arrow pointing where the swell is GOING (direction + 180°). */
export function arrowTo(deg: number | null): string {
  return deg == null ? '' : ARROWS[octant(deg + 180)];
}

/** "2026-11-25T13:00" -> "13:00" */
export function hourOf(isoLocal: string | undefined): string {
  return isoLocal ? isoLocal.slice(11, 16) : DASH;
}

/**
 * Wave height at the beach shown as a range (±15%, rounded to 0.1 m),
 * e.g. 0.82 -> "0,7–0,9 M". Surf sites show it like this too.
 */
export function beachRange(v: number | null): string {
  if (v == null) return DASH;
  const lo = Math.max(0.1, Math.round(v * 0.85 * 10) / 10);
  const hi = Math.max(lo, Math.round(v * 1.15 * 10) / 10);
  const f = (n: number) => n.toFixed(1).replace('.', ',');
  return lo === hi ? `${f(lo)} M` : `${f(lo)}–${f(hi)} M`;
}
