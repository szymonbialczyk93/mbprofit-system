// Dni robocze (pn–pt) z pominięciem świąt ustawowych w Polsce.
// Od 2025 r. Wigilia (24.12) jest dniem wolnym od pracy.

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

/** Wielkanoc (algorytm Meeusa/Jonesa/Butchera) */
function wielkanoc(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mies = Math.floor((h + l - 7 * m + 114) / 31), dzien = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(y, mies, dzien);
}

const cache = new Map<number, Map<string, string>>();
export function swieta(y: number): Map<string, string> {
  if (cache.has(y)) return cache.get(y)!;
  const w = wielkanoc(y);
  const plus = (n: number) => iso(new Date(w.getTime() + n * 864e5));
  const m = new Map<string, string>([
    [`${y}-01-01`, 'Nowy Rok'], [`${y}-01-06`, 'Trzech Króli'], [iso(w), 'Wielkanoc'], [plus(1), 'Poniedziałek Wielkanocny'],
    [`${y}-05-01`, 'Święto Pracy'], [`${y}-05-03`, 'Święto Konstytucji 3 Maja'], [plus(49), 'Zielone Świątki'], [plus(60), 'Boże Ciało'],
    [`${y}-08-15`, 'Wniebowzięcie NMP'], [`${y}-11-01`, 'Wszystkich Świętych'], [`${y}-11-11`, 'Święto Niepodległości'],
    [`${y}-12-25`, 'Boże Narodzenie'], [`${y}-12-26`, 'Drugi dzień Bożego Narodzenia'],
  ]);
  if (y >= 2025) m.set(`${y}-12-24`, 'Wigilia');
  cache.set(y, m);
  return m;
}

export const swieto = (d: string) => swieta(Number(d.slice(0, 4))).get(d);
export const weekend = (d: string) => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w === 0 || w === 6; };
export const roboczy = (d: string) => !weekend(d) && !swieto(d);

/** Kolejne daty YYYY-MM-DD od–do włącznie */
export function* zakres(od: string, doD: string) {
  for (let t = Date.parse(`${od}T00:00:00Z`), k = Date.parse(`${doD}T00:00:00Z`); t <= k; t += 864e5) yield iso(new Date(t));
}

export function dniRobocze(od: string, doD: string): number {
  let n = 0;
  for (const d of zakres(od, doD)) if (roboczy(d)) n++;
  return n;
}

/** Część okresu przypadająca na dany rok (urlop na przełomie lat liczy się do dwóch limitów) */
export function dniRoboczeWRoku(od: string, doD: string, rok: number): number {
  const a = od > `${rok}-01-01` ? od : `${rok}-01-01`;
  const b = doD < `${rok}-12-31` ? doD : `${rok}-12-31`;
  return a <= b ? dniRobocze(a, b) : 0;
}

/** „1 dzień roboczy”, „3 dni robocze”, „5 dni roboczych” */
export function dniTekst(n: number): string {
  if (n === 1) return '1 dzień roboczy';
  const j = n % 10, d = n % 100;
  return `${n} ${j >= 2 && j <= 4 && (d < 12 || d > 14) ? 'dni robocze' : 'dni roboczych'}`;
}

export const dzienTygodnia = (d: string) => ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'so'][new Date(`${d}T00:00:00Z`).getUTCDay()];
