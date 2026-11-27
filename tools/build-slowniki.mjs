// Buduje słowniki (CSV) i raport jakości danych z eksportów JSON arkuszy oraz plików .ics (TeamUp).
// Uruchom: node tools/build-slowniki.mjs   (najpierw tools/xlsx-to-json.ps1 → dane/zrodla/*.json)
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const SRC = new URL('dane/zrodla/', ROOT);
const OUT = new URL('dane/slowniki/', ROOT);
mkdirSync(OUT, { recursive: true });

const load = (f) => JSON.parse(readFileSync(new URL(f, SRC), 'utf8').replace(/^﻿/, ''));
const asArr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const t = (v) => (v ?? '').toString().replace(/\s+/g, ' ').trim();
const fold = (s) => t(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/gi, 'l').toLowerCase();
const key = (s) => fold(s).replace(/[^a-z0-9]/g, '');
const pad = (n, w = 3) => String(n).padStart(w, '0');
const excelDate = (v) => {
  const n = Number(v);
  if (!v || Number.isNaN(n) || n < 20000 || n > 80000) return '';
  return new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10);
};
const csvCell = (v) => { const s = (v ?? '').toString(); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const writeCsv = (name, header, rows) => {
  const body = [header.join(';'), ...rows.map((r) => header.map((h) => csvCell(r[h])).join(';'))].join('\r\n');
  writeFileSync(new URL(name, OUT), '﻿' + body + '\r\n', 'utf8'); // BOM → poprawne polskie znaki w Excelu
  return rows.length;
};
const issues = []; // { obszar, problem, wartosc, gdzie, sugestia }
const issue = (obszar, problem, wartosc, gdzie = '', sugestia = '') => issues.push({ obszar, problem, wartosc, gdzie, sugestia });

// ───────────── POPRAWKI RĘCZNE (dane/poprawki/*.csv) — wypełnia biuro, skrypt ich nie nadpisuje ─────────────
const POPR = new URL('dane/poprawki/', ROOT);
mkdirSync(POPR, { recursive: true });
const decode = (buf) => {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.subarray(3).toString('utf8');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1250').decode(buf); } // Excel „CSV” bez UTF-8
};
const parseCsv = (text) => {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const d = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === d) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [h, ...rest] = rows.filter((r) => r.some((c) => c.trim()));
  return h ? rest.map((r) => Object.fromEntries(h.map((k, i) => [k.trim(), (r[i] ?? '').trim()]))) : [];
};
const readPoprawka = (name) => { try { return parseCsv(decode(readFileSync(new URL(name, POPR)))); } catch { return []; } };
// zapis z zachowaniem tego, co wpisał człowiek: kolumny `editable` z istniejącego pliku wygrywają; wiersze z wpisami nigdy nie znikają
const writePoprawka = (name, header, keyCol, generated, editable) => {
  const existing = readPoprawka(name);
  const exMap = new Map(existing.map((r) => [r[keyCol], r]));
  const hasInput = (r) => editable.some((c) => t(r[c]));
  const out = generated.map((g) => { const e = exMap.get(g[keyCol]); if (e) for (const c of editable) if (t(e[c])) g[c] = e[c]; return g; });
  const genKeys = new Set(generated.map((g) => g[keyCol]));
  for (const e of existing) if (!genKeys.has(e[keyCol]) && hasInput(e)) out.push(e);
  const body = [header.join(';'), ...out.map((r) => header.map((h) => csvCell(r[h])).join(';'))].join('\r\n');
  writeFileSync(new URL(name, POPR), '﻿' + body + '\r\n', 'utf8');
  return out.length;
};
const normDate = (s) => {
  const v = t(s); if (!v) return '';
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = v.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})$/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return excelDate(v) || '';
};
const popPojazdy = new Map(readPoprawka('pojazdy_terminy.csv').map((r) => [r.nr_rej, r]));
const popDoWyj = readPoprawka('osoby_do_wyjasnienia.csv');
const popPseudoRozp = readPoprawka('pseudonimy_z_rozpiski.csv');
const popPseudoNowe = readPoprawka('pseudonimy_nowe.csv');
const popUrlopy = new Map(readPoprawka('urlopy_przypisania.csv').map((r) => [r.wpis, r]));
const today = new Date().toISOString().slice(0, 10);

// ───────────────────────── POJAZDY ─────────────────────────
const flota = load('flota.json');
const BRANDS = { 'MERCEDES-BENZ': 'MERCEDES-BENZ', 'MISTHUBISHI': 'MITSUBISHI' };
const plateKey = (p) => t(p).toUpperCase().replace(/[^A-Z0-9]/g, '');
const plateFmt = (p) => {
  const raw = t(p).toUpperCase().replace(/\?+/g, '').trim();
  if (!raw || /^-+$/.test(raw)) return '';
  if (/\s/.test(raw)) return raw.replace(/\s+/g, ' ');
  const m = raw.match(/^([A-Z]{2,3})(\d.*)$/); // KK2332M → KK 2332M
  return m ? `${m[1]} ${m[2]}` : raw;
};
const pojazdy = [];
const plateSeen = new Map();
let vi = 0;
for (const r of asArr(flota['Arkusz1']).filter((r) => r.row > 1)) {
  const c = r.cells;
  if (!t(c.B) && !t(c.D) && !t(c.C)) continue;
  vi++;
  const id = `V${pad(vi)}`;
  const nr = plateFmt(c.D);
  const zad = t(c.E);
  let status = 'aktywny';
  if (/sprzedan/i.test(zad)) status = 'sprzedany';
  else if (/do rejestracji/i.test(t(c.I))) status = 'do_rejestracji';
  else if (/do odbioru/i.test(t(c.I))) status = 'do_odbioru';
  else if (/serwis/i.test(zad)) status = 'serwis';
  const marka = BRANDS[t(c.B).toUpperCase()] ?? t(c.B).toUpperCase();
  const v = {
    id, nr_rej: nr, nr_rej_klucz: plateKey(nr), nr_rej_w_arkuszu: t(c.D), marka, model: t(c.C), rodzaj: t(c.J), firma: t(c.F),
    zadanie: zad, status, rok_produkcji: t(c.K).replace(/\.0$/, ''), data_pierwszej_rej: excelDate(c.L), vin: t(c.M),
    paliwo: t(c.O), norma_euro: t(c.P), dmc_kg: t(c.W).replace(/\.0$/, ''), ladownosc_kg: t(c.S).replace(/\.0$/, ''),
    sct_krakow: t(c.G), skan_dowodu: t(c.H) === 'T' ? 'tak' : '', data_badania_tech: excelDate(c.Y), data_oc: '', ubezpieczyciel: '',
    przebieg: t(c.X).replace(/\.0$/, ''), uwagi: t(c.I),
  };
  v._bt_arkusz = v.data_badania_tech;
  const o = popPojazdy.get(nr || id);
  if (o) {
    if (normDate(o.nowa_data_badania)) v.data_badania_tech = normDate(o.nowa_data_badania);
    if (normDate(o.data_oc)) v.data_oc = normDate(o.data_oc);
    if (t(o.ubezpieczyciel)) v.ubezpieczyciel = t(o.ubezpieczyciel);
    if (t(o.nowy_status)) v.status = fold(o.nowy_status).replace(/\s+/g, '_');
    if (t(o.uwagi)) v.uwagi = [v.uwagi, t(o.uwagi)].filter(Boolean).join(' | ');
  }
  pojazdy.push(v);
  const where = `spisFlota wiersz ${r.row}`;
  if (!nr) issue('Pojazdy', 'Brak numeru rejestracyjnego', `${marka} ${v.model}`.trim(), where, 'uzupełnić lub oznaczyć jako maszyna bez rejestracji');
  else {
    if (t(c.D) !== nr) issue('Pojazdy', 'Niejednolity zapis tablicy', t(c.D), where, `→ ${nr}`);
    if (plateSeen.has(v.nr_rej_klucz)) issue('Pojazdy', 'Zdublowana tablica', nr, `${where} i wiersz ${plateSeen.get(v.nr_rej_klucz)}`, 'usunąć duplikat');
    plateSeen.set(v.nr_rej_klucz, r.row);
  }
  if (t(c.B) && t(c.B) !== marka) issue('Pojazdy', 'Niejednolity zapis marki', t(c.B), where, `→ ${marka}`);
  if (!['sprzedany', 'wycofany'].includes(v.status) && nr) {
    const postoj = ['serwis', 'nieczynny'].includes(v.status);
    if (!v.data_badania_tech) issue('Pojazdy', 'Brak daty badania technicznego', nr, where, 'uzupełnić w poprawki/pojazdy_terminy.csv');
    else if (v.data_badania_tech < today && postoj) issue('Pojazdy', 'Badanie nieważne — auto w serwisie / nieczynne', `${nr} (${v.data_badania_tech})`, where, 'przed powrotem do pracy zrobić badanie');
    else if (v.data_badania_tech < today) issue('Pojazdy', 'Przeterminowane badanie techniczne', `${nr} (${v.data_badania_tech})`, where, 'PILNE: sprawdzić; nową datę lub status wpisać w poprawki/pojazdy_terminy.csv');
  }
}
const bezOC = pojazdy.filter((v) => !['sprzedany', 'wycofany'].includes(v.status) && v.nr_rej && !v.data_oc).length;
if (bezOC) issue('Pojazdy', 'Brak daty OC', `${bezOC} pojazdów`, 'spisFlota (brak kolumny)', 'uzupełnić w poprawki/pojazdy_terminy.csv');

// ───────────────────────── PRACOWNICY ─────────────────────────
const roz = load('rozpiska.json');
const czerwiec = new Map(asArr(roz['Czerwiec 2026']).filter((r) => r.row > 3).map((r) => [key(r.cells.D), t(r.cells.AL)]));
const SEKCJE = { P: 'Pojemniki', S: 'Śmieciarki', W: 'Worki szkło', B: 'Worki bio', Bio: 'Worki bio', N: 'Niepołomice', K: 'Kłaj' };
const titleCase = (s) => t(s).toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
// Stara lista z rozpiski: źródło pseudonimów (i fallback, gdy brak listy kadrowej).
const stara = asArr(roz['Lista Pracowników']).filter((r) => r.row > 2 && (t(r.cells.D) || t(r.cells.B)))
  .map((r) => ({ row: r.row, imie: t(r.cells.B), nazwisko: t(r.cells.C), pseudonim: t(r.cells.D), nieaktywny: t(r.cells.F) === 'NIEAKTYWNY', uzyty: false }));
const pracownicy = [];
let pi = 0;
const newPerson = (o) => { pi++; const p = { id: `P${pad(pi)}`, imie: '', nazwisko: '', pseudonim: '', status: 'aktywny', firma: '', umowa: '', stanowisko: '', uczen: '', rola: '', sekcja_domyslna: '', telefon: '', limit_urlopu_dni: '', aliasy: '', uwagi: '', ...o }; pracownicy.push(p); return p; };
// "Nazwisko [Nazwisko2] Imię" → { nazwisko, imie }; dopiski typu "U", "uczen", "od 13*05" są odcinane.
const splitName = (raw) => {
  const s = t(raw).replace(/\bucze[nń]\b/gi, '').replace(/\bod\b.*$/i, '').replace(/\s+u\s*$/i, '').trim();
  const w = s.split(' ').filter(Boolean);
  if (w.length === 1) return { nazwisko: '', imie: titleCase(w[0]) };
  return { nazwisko: titleCase(w.slice(0, -1).join(' ')), imie: titleCase(w.at(-1)) };
};
// dopasowanie osoby z listy kadrowej do starej listy (pseudonim)
const lev1 = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1); };
const matchStara = (nazwisko, imie) => {
  const kn = key(nazwisko), ki = key(imie);
  const one = (arr) => (arr.length === 1 ? arr[0] : null);
  const free = stara.filter((s) => !s.uzyty);
  return one(free.filter((s) => key(s.nazwisko) === kn && key(s.imie) === ki))
    ?? one(free.filter((s) => kn && key(s.nazwisko) === kn && key(s.imie).slice(0, 2) === ki.slice(0, 2))) // Bogdan/Bogusław, Bartek/Bartłomiej
    ?? one(free.filter((s) => kn && key(s.imie) === ki && lev1(key(s.nazwisko), kn))) // literówka w nazwisku (Kowalki/Kowalski)
    ?? one(free.filter((s) => kn && key(s.imie) === ki && key(kn).startsWith(key(s.nazwisko)) && s.nazwisko)) // „Nowak” vs „Nowak Kowalski” (nazwisko dwuczłonowe)
    ?? one(free.filter((s) => !s.nazwisko && key(s.imie) === ki)); // osoba zapisana tylko imieniem
};
const FIRMY = { MB: 'MB', GROUP: 'MB GROUP', MBB: 'MBB' };
let lista = null;
try { lista = asArr(load('lista_pracownikow.json')['Arkusz1']); } catch { /* brak listy kadrowej → stara lista */ }
if (lista) {
  const seen = new Set();
  for (const r of lista.filter((r) => r.row > 1 && r.row < 128)) { // 2–71 obecni, 72–127 wyrejestrowani (X); dalej archiwum bez danych
    const c = r.cells; if (!t(c.C)) continue;
    const { nazwisko, imie } = splitName(c.C);
    const k = key(nazwisko + imie);
    const wyrej = t(c.B).toUpperCase() === 'X';
    if (seen.has(k)) { if (!wyrej) issue('Pracownicy', 'Osoba wpisana dwukrotnie na liście kadrowej', t(c.C), `Lista 10/2026 wiersz ${r.row}`, 'usunąć duplikat'); continue; }
    seen.add(k);
    const s = wyrej ? null : matchStara(nazwisko, imie);
    if (s) s.uzyty = true;
    const p = newPerson({
      imie, nazwisko, pseudonim: s?.pseudonim ?? '', status: wyrej ? 'wyrejestrowany' : 'aktywny',
      firma: FIRMY[t(c.D).toUpperCase()] ?? t(c.D), umowa: t(c.F), stanowisko: t(c.G), uczen: /^t/i.test(t(c.E)) || /ucze[nń]|\su\s*$/i.test(t(c.C)) ? 'tak' : '',
      sekcja_domyslna: s ? SEKCJE[czerwiec.get(key(s.pseudonim))] ?? '' : '',
      uwagi: s && (key(s.imie) !== key(imie) || key(s.nazwisko) !== key(nazwisko)) ? `w starej liście: „${s.imie} ${s.nazwisko}”` : '',
    });
    if (!wyrej) {
      if (!nazwisko) issue('Pracownicy', 'Brak nazwiska na liście kadrowej', t(c.C), `Lista 10/2026 wiersz ${r.row}`, 'uzupełnić');
      if (!s) issue('Pracownicy', 'Pracownik bez pseudonimu (brak w starej liście z rozpiski)', `${p.nazwisko} ${p.imie}`.trim(), `Lista 10/2026 wiersz ${r.row}`, 'nadać pseudonim, jeśli używany w rozpisce');
      if (!p.umowa) issue('Pracownicy', 'Brak rodzaju umowy', `${p.nazwisko} ${p.imie}`.trim(), `Lista 10/2026 wiersz ${r.row}`, 'uzupełnić');
    }
  }
  for (const s of stara.filter((s) => !s.uzyty)) {
    newPerson({ imie: s.imie, nazwisko: s.nazwisko, pseudonim: s.pseudonim, status: 'do_wyjasnienia', uwagi: 'jest w starej liście z rozpiski, brak na liście kadrowej 10/2026' });
    issue('Pracownicy', 'Osoba ze starej listy nie występuje na liście kadrowej 10/2026', `${s.pseudonim}${s.nazwisko ? ` (${s.imie} ${s.nazwisko})` : ''}`, `Lista Pracowników (rozpiska) wiersz ${s.row}`, 'zwolniona? inna pisownia? brak umowy?');
  }
} else {
  for (const s of stara) newPerson({ imie: s.imie, nazwisko: s.nazwisko, pseudonim: s.pseudonim, status: s.nieaktywny ? 'nieaktywny' : 'aktywny', sekcja_domyslna: SEKCJE[czerwiec.get(key(s.pseudonim))] ?? '' });
}
// ── zastosowanie poprawek ręcznych dotyczących pracowników (osoby wskazywane jako „Nazwisko Imię” lub pseudonim) ──
const resolvePerson = (txt) => {
  const k = key(txt); if (!k) return null;
  const hits = pracownicy.filter((p) => p.status !== 'usuniety' && (key(p.nazwisko + p.imie) === k || key(p.imie + p.nazwisko) === k || (p.pseudonim && key(p.pseudonim) === k)));
  const act = hits.filter((p) => p.status !== 'wyrejestrowany');
  return act.length === 1 ? act[0] : hits.length === 1 ? hits[0] : null;
};
const addAlias = (p, a) => { const s = new Set(p.aliasy ? p.aliasy.split(' | ') : []); s.add(a); p.aliasy = [...s].join(' | '); };
const setPseudo = (p, ps) => { if (!p.pseudonim) p.pseudonim = ps; else if (key(p.pseudonim) !== key(ps)) addAlias(p, ps); };
for (const r of popDoWyj) {
  const dec = fold(r.decyzja);
  if (!dec) continue;
  const p = pracownicy.find((x) => x.status === 'do_wyjasnienia' && key(x.pseudonim) === key(r.pseudonim));
  if (!p) continue;
  if (dec.startsWith('zwolnion')) { p.status = 'zwolniony'; }
  else if (dec.startsWith('pracuje')) { p.status = 'aktywny'; p.uwagi = 'BRAK NA LIŚCIE KADROWEJ — dopisać'; issue('Pracownicy', 'Pracuje, ale brak na liście kadrowej', `${p.pseudonim} (${p.imie} ${p.nazwisko})`.trim(), 'poprawki/osoby_do_wyjasnienia.csv', 'dopisać do listy kadrowej'); }
  else if (dec.startsWith('ta sama')) {
    const target = resolvePerson(r.pracownik);
    if (!target) { issue('Poprawki', 'Nie rozpoznano osoby', r.pracownik, `osoby_do_wyjasnienia.csv: ${r.pseudonim}`, 'wpisać „Nazwisko Imię” jak na liście kadrowej'); continue; }
    setPseudo(target, p.pseudonim); p.status = 'usuniety';
  }
}
for (const r of popPseudoNowe) if (t(r.pseudonim)) { const p = resolvePerson(r.pracownik); if (p) setPseudo(p, t(r.pseudonim)); else issue('Poprawki', 'Nie rozpoznano osoby', r.pracownik, 'pseudonimy_nowe.csv', 'wpisać „Nazwisko Imię” jak na liście kadrowej'); }
for (const r of popPseudoRozp) if (t(r.pracownik)) {
  if (fold(r.pracownik).startsWith('pomin')) continue;
  const p = resolvePerson(r.pracownik); if (p) setPseudo(p, t(r.pseudonim)); else issue('Poprawki', 'Nie rozpoznano osoby', r.pracownik, `pseudonimy_z_rozpiski.csv: ${r.pseudonim}`, 'wpisać „Nazwisko Imię” jak na liście kadrowej');
}
for (let i = pracownicy.length - 1; i >= 0; i--) if (pracownicy[i].status === 'usuniety') pracownicy.splice(i, 1);

// pseudonimy-duplikaty
const pseudoCount = new Map();
for (const p of pracownicy) if (p.pseudonim) pseudoCount.set(key(p.pseudonim), (pseudoCount.get(key(p.pseudonim)) || 0) + 1);
for (const [k, n] of pseudoCount) if (n > 1) issue('Pracownicy', 'Zdublowany pseudonim', k, 'Lista Pracowników', 'pseudonim musi być unikalny');

// dopasowanie dowolnego tekstu (pseudonim, imię, nazwisko, "Nazwisko Imię") → pracownik
const index = new Map();
const addIdx = (k, p) => { if (!k) return; if (!index.has(k)) index.set(k, new Set()); index.get(k).add(p); };
for (const p of pracownicy) {
  addIdx(key(p.pseudonim), p);
  addIdx(key(p.nazwisko), p);
  addIdx(key(`${p.imie}${p.nazwisko}`), p);
  addIdx(key(`${p.nazwisko}${p.imie}`), p);
  for (const a of p.aliasy ? p.aliasy.split(' | ') : []) addIdx(key(a), p);
}
// podpowiedź dla nierozpoznanych wpisów: wspólny początek (4 litery) imienia, nazwiska lub pseudonimu
const suggest = (raw, skipStatus = ['wyrejestrowany']) => {
  const ws = fold(raw).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  const hits = pracownicy.filter((p) => !skipStatus.includes(p.status) &&ws.some((w) => [p.imie, p.nazwisko, p.pseudonim].some((x) => x && key(x).length >= 4 && key(x).slice(0, 4) === w.slice(0, 4))));
  return hits.length && hits.length <= 3 ? `może: ${hits.map((p) => `${p.nazwisko} ${p.imie}`.trim()).join(' / ')}` : '';
};
const matchPerson = (raw) => {
  const words = fold(raw).replace(/\b(l4|urlop|ch|chorobowe|do potwierdzenia|nz|uz|na zadanie)\b/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
  const cands = [key(words.join('')), ...words.map((w) => key(w))];
  for (const k of cands) {
    const s = index.get(k); if (!s) continue;
    const arr = [...s]; if (arr.length === 1) return arr[0];
    const act = arr.filter((p) => p.status !== 'wyrejestrowany'); if (act.length === 1) return act[0];
  }
  return null;
};

// ─────────── Rozpiska: kto i jakie auta są wpisywane, a nie ma ich w słownikach ───────────
const PEOPLE_COLS = new Set(['E', 'F', 'K', 'L', 'M', 'Q', 'R', 'S']);
const AUTO_COLS = new Set(['D', 'J', 'P']);
const HEADER = /^(kierowca|pomocnik|auto|brygada|rejon|uwagi|nieobecni|baza)$/i;
const plateIdx = new Map(pojazdy.map((v) => [v.nr_rej_klucz, v]));
const rozUnknownPeople = new Map(); const rozUnknownCars = new Map();
for (const r of asArr(roz['Dzienna rozpiska']).filter((r) => r.row >= 5 && r.row <= 29)) {
  for (const [col, val] of Object.entries(r.cells)) {
    const v = t(val);
    if (!v || HEADER.test(v) || /^[🟡🔵🟢🚛🗑⚡]/u.test(v)) continue;
    if (AUTO_COLS.has(col) && /\d/.test(v)) {
      if (!plateIdx.has(plateKey(v))) rozUnknownCars.set(v, `Dzienna rozpiska ${col}${r.row}`);
      continue;
    }
    if ((PEOPLE_COLS.has(col) || col === 'P') && !/\d/.test(v) && !/^scania$/i.test(v)) { // kol. P bywa też listą osób (BAZA, bloki bez nagłówka)
      const hit = pracownicy.find((p) => p.pseudonim && key(p.pseudonim) === key(v)) ?? matchPerson(v);
      if (!hit) rozUnknownPeople.set(v, `Dzienna rozpiska ${col}${r.row}`);
      else if (!hit.rola) hit.rola = ['E', 'K', 'Q'].includes(col) ? 'kierowca' : 'pomocnik';
    }
  }
}
for (const [v, w] of rozUnknownPeople) issue('Rozpiska', 'Osoba z rozpiski nie istnieje w liście pracowników', v, w, suggest(v) || 'dodać do słownika lub poprawić pseudonim');
for (const [v, w] of rozUnknownCars) issue('Rozpiska', 'Auto z rozpiski nie istnieje w spisie floty', v, w, 'dodać pojazd lub poprawić tablicę');

// ─────────── BRYGADY WEWNĘTRZNE: propozycja numeracji na podstawie układu rozpiski ───────────
// Kody zaczynają się od litery (P11, SM1…), więc nie kolidują z kodami MPO (zaczynają się od cyfry: 32BR, 89BV…).
const rozRows = new Map(asArr(roz['Dzienna rozpiska']).map((r) => [r.row, r.cells]));
const cell = (row, col) => t(rozRows.get(row)?.[col]);
const findPerson = (v) => pracownicy.find((p) => key(p.pseudonim) === key(v));
const findCar = (v) => plateIdx.get(plateKey(v));
const brygWew = [];
const addSlot = (kod, sekcja, rejon, nazwa, row, cols, uwagi = '') => {
  const [ca, ck, ...cps] = cols;
  const auto = ca ? cell(row, ca) : '';
  const car = auto && /\d/.test(auto) ? findCar(auto) : null;
  const ludzie = [ck, ...cps].filter(Boolean).map((c) => cell(row, c)).filter(Boolean);
  const kier = ck ? cell(row, ck) : '';
  brygWew.push({
    kod, sekcja, sektor_rejon: rejon, nazwa_w_rozpisce: nazwa,
    auto_w_ostatniej_rozpisce: auto ? (car ? `${car.nr_rej} (${car.id})` : `${auto} (?)`) : '',
    kierowca_w_ostatniej_rozpisce: kier ? (findPerson(kier) ? `${kier} (${findPerson(kier).id})` : `${kier} (?)`) : '',
    pomocnicy_w_ostatniej_rozpisce: ludzie.filter((x) => x !== kier).map((x) => (findPerson(x) ? `${x} (${findPerson(x).id})` : `${x} (?)`)).join(', '),
    aktywna: 'tak', uwagi,
  });
};
for (let row = 5; row <= 18; row++) { const rej = cell(row, 'C'); if (rej) addSlot(`P${rej}`, 'Pojemniki', `rejon ${rej}`, `rejon ${rej}`, row, ['D', 'E', 'F']); }
for (let row = 5; row <= 7; row++) { const s = cell(row, 'I').replace(/\D/g, ''); if (s) addSlot(`SM${s}`, 'Śmieciarki', `sektor ${s}`, cell(row, 'I'), row, ['J', 'K', 'L', 'M']); }
for (let row = 13, i = 1; row <= 15; row++, i++) if (cell(row, 'J')) addSlot(`N${i}`, 'Niepołomice', '', `Niepołomice ${i}`, row, ['J', 'K', 'L']);
for (let row = 5, i = 1; row <= 7; row++, i++) if (cell(row, 'P')) addSlot(`K${i}`, 'Kłaj', '', `Kłaj ${i}`, row, ['P', 'Q', 'R']);
for (let row = 22; row <= 24; row++) { const s = cell(row, 'C').replace(/\D/g, ''); if (s) addSlot(`WS${s}`, 'Worki szkło', `sektor ${s}`, cell(row, 'B'), row, ['D', 'E', 'F']); }
for (let row = 22, extra = 6; row <= 28; row++) {
  const name = cell(row, 'I'); if (!name) continue;
  const s = name.match(/s\s*(\d)/i)?.[1];
  addSlot(s ? `WB${s}` : `WB${extra++}`, 'Worki bio', s ? `sektor ${s}` : '', name, row, ['J', 'K', 'L'], s ? '' : 'nazwa w rozpisce od osoby/auta — nadać stały kod');
}
addSlot('BAZA', 'Baza', '', 'BAZA', 12, [null, 'P', 'Q'], 'prace na bazie, bez auta — lista osób zmienna');
for (let row = 24, i = 1; row <= 28; row++, i++) if (cell(row, 'P') || cell(row, 'Q')) addSlot(`X${i}`, '? (do ustalenia)', '', 'blok bez nagłówka w rozpisce (kol. P–S)', row, [null, 'P', 'Q', 'R', 'S'], 'ustalić, co to za zespoły (pieszo? worki ręcznie?)');
// kontrola: to samo auto w dwóch brygadach
const carUse = new Map();
for (const b of brygWew) { const a = b.auto_w_ostatniej_rozpisce.split(' ')[0] && b.auto_w_ostatniej_rozpisce; if (a) carUse.set(a, [...(carUse.get(a) ?? []), b.kod]); }
for (const [a, kody] of carUse) if (kody.length > 1) issue('Rozpiska', 'To samo auto w kilku brygadach jednego dnia', a, kody.join(', '), 'sprawdzić (może kursuje na zmiany) — system będzie to zgłaszał');

// ───────────────────────── URLOPY (TeamUp .ics) ─────────────────────────
const icsFiles = readdirSync(SRC).filter((f) => f.endsWith('.ics'));
const urlopy = [];
const icsDate = (s) => { const m = (s || '').match(/(\d{4})(\d{2})(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };
const unescapeIcs = (s) => s.replace(/\\n/g, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
for (const f of icsFiles) {
  const raw = readFileSync(new URL(f, SRC), 'utf8').replace(/\r?\n[ \t]/g, ''); // rozwinięcie zawiniętych linii
  const kal = /potwierdz/i.test(f) ? 'do_potwierdzenia' : /nagle/i.test(f) ? 'nagla_nieobecnosc' : 'urlop';
  for (const ev of raw.split('BEGIN:VEVENT').slice(1)) {
    const get = (k) => { const m = ev.match(new RegExp(`^${k}[^:\\n]*:(.*)$`, 'm')); return m ? unescapeIcs(m[1].trim()) : ''; };
    const summary = get('SUMMARY');
    const start = icsDate(get('DTSTART'));
    let end = icsDate(get('DTEND'));
    if (/DTEND;VALUE=DATE/.test(ev) && end) { const d = new Date(end); d.setUTCDate(d.getUTCDate() - 1); end = d.toISOString().slice(0, 10); } // DTEND wyłączne
    const ov = popUrlopy.get(summary);
    if (ov && fold(ov.pracownik).startsWith('pomin')) continue; // wpis nie dotyczy pracownika (np. nagłówek, notatka)
    const p = (ov && t(ov.pracownik) ? resolvePerson(ov.pracownik) : null) ?? matchPerson(summary);
    if (ov && t(ov.pracownik) && !resolvePerson(ov.pracownik)) issue('Poprawki', 'Nie rozpoznano osoby', ov.pracownik, `urlopy_przypisania.csv: ${summary}`, 'wpisać „Nazwisko Imię” jak na liście kadrowej');
    const typ = /l4|chor/i.test(summary) ? 'L4' : kal === 'nagla_nieobecnosc' ? 'nieobecnosc_nagla' : 'urlop';
    urlopy.push({ kalendarz: kal, wpis: summary, od: start, do: end || start, typ, pracownik_id: p?.id ?? '', pracownik: p ? `${p.imie} ${p.nazwisko} (${p.pseudonim})` : '', status: kal === 'do_potwierdzenia' ? 'wniosek' : 'zatwierdzony' });
    if (p) { const a = new Set(p.aliasy ? p.aliasy.split(' | ') : []); if (key(summary) !== key(p.pseudonim)) a.add(summary); p.aliasy = [...a].slice(0, 8).join(' | '); }
  }
}
const unmatched = new Map();
for (const u of urlopy.filter((u) => !u.pracownik_id)) unmatched.set(u.wpis, (unmatched.get(u.wpis) || 0) + 1);
for (const [w, n] of [...unmatched].sort((a, b) => b[1] - a[1])) issue('Urlopy', 'Wpis w kalendarzu nie pasuje do żadnego pracownika', `${w} (${n}×)`, 'TeamUp', suggest(w) || 'przypisać ręcznie w urlopy_import.csv (kolumna pracownik_id)');

// ───────────────────────── ZGŁOSZENIA → brygady i słowniki ─────────────────────────
const dz = asArr(load('dziennik.json')['Zgłoszenia 2026']).filter((r) => r.row > 1);
const BRYG = /^(\d{1,3})\s*([A-ZŁ]{1,4})$/;
const brygady = new Map(); const odbiorcy = new Map();
const bump = (m, k, extra) => { const o = m.get(k) ?? { ...extra, liczba_zgloszen_2026: 0 }; o.liczba_zgloszen_2026++; m.set(k, o); };
const opisy = [];
for (const r of dz) {
  const n = t(r.cells.N).toUpperCase().replace(/(\d+\s*[A-ZŁ]+)\s+(?=\d)/g, '$1/'); // "6BR 32BR" → "6BR/32BR"
  if (n) for (const part of n.split(/[\/,+]| I /).map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(BRYG);
    if (m) { const kod = `${Number(m[1])}${m[2]}`; bump(brygady, kod, { kod, numer: Number(m[1]), grupa: m[2] }); if (part.replace(/\s/g, '') !== part) bump(odbiorcy, `__spacje__${part}`, { nazwa: part }); }
    else bump(odbiorcy, part, { nazwa: part });
  }
  opisy.push(fold(r.cells.K));
}
const spaced = [...odbiorcy.entries()].filter(([k]) => k.startsWith('__spacje__'));
for (const [k] of spaced) odbiorcy.delete(k);
if (spaced.length) issue('Zgłoszenia', 'Kody brygad zapisywane ze spacją (np. „10 BD”)', spaced.map(([, v]) => v.nazwa).slice(0, 12).join(', '), 'dziennik kol. N', 'w systemie wybór z listy — zniknie');

const grupy = new Map();
for (const b of brygady.values()) { const g = grupy.get(b.grupa) ?? { grupa: b.grupa, liczba_brygad: 0, liczba_zgloszen_2026: 0, przyklady: [] }; g.liczba_brygad++; g.liczba_zgloszen_2026 += b.liczba_zgloszen_2026; if (g.przyklady.length < 6) g.przyklady.push(b.kod); grupy.set(b.grupa, g); }

// proste wartości słownikowe z dziennika + błędy literówek
const valueDict = (col, label, known) => {
  const m = new Map();
  for (const r of dz) { const v = t(r.cells[col]); if (v) m.set(v, (m.get(v) || 0) + 1); }
  for (const [v, n] of m) if (known && !known.includes(v)) issue('Zgłoszenia', `Nietypowa wartość: ${label}`, `${v} (${n}×)`, `dziennik kol. ${col}`, 'w systemie wybór z listy');
  return m;
};
const dysp = valueDict('C', 'dyspozytor', ['RM', 'AN', 'ŁM', 'BL', 'MB', 'MJ']);
valueDict('G', 'typ deklaracji', ['DJ', 'DW', 'DM', 'DB']);
valueDict('H', 'sektor', ['1', '2', '5']);
valueDict('P', 'zrealizowane', ['TAK', 'NIE']);
valueDict('F', 'rodzaj zgłoszenia', ['Brak odbioru', 'INNE']);

// propozycja podkategorii na podstawie słów w opisie (do dyskusji z dyspozytorami)
const KAT = [
  ['brak_odbioru_bio', 'Brak odbioru — BIO', /\bbio/], ['brak_odbioru_zmieszane', 'Brak odbioru — zmieszane', /zmiesz/],
  ['brak_odbioru_papier', 'Brak odbioru — papier', /papier/], ['brak_odbioru_tworzywa', 'Brak odbioru — tworzywa/metale', /tworzyw|plastik|metal/],
  ['brak_odbioru_szklo', 'Brak odbioru — szkło', /szkl/], ['brak_odbioru_segregacja', 'Brak odbioru — segregacja (zestaw)', /segreg|zestaw/],
  ['dodatkowy_odbior', 'Prośba o dodatkowy odbiór', /dodatkow/], ['uszkodzony_pojemnik', 'Uszkodzony / zniszczony pojemnik', /uszkodz|zniszcz/],
  ['mycie_pojemnikow', 'Mycie pojemników', /myci/], ['harmonogram', 'Pytanie o harmonogram / terminy', /harmonogram|termin/],
  ['balagan', 'Bałagan / rozsypane odpady', /balagan|rozsyp/], ['worki', 'Worki (brak / pozostawienie)', /work/],
];
const katCount = KAT.map(([kod, nazwa, re]) => ({ kod, nazwa, trafien_w_opisach: opisy.filter((o) => re.test(o)).length }));

// ───────────────────────── ZAPIS ─────────────────────────
const out = {};
out['pojazdy.csv'] = writeCsv('pojazdy.csv', ['id', 'nr_rej', 'nr_rej_klucz', 'nr_rej_w_arkuszu', 'status', 'marka', 'model', 'rodzaj', 'firma', 'zadanie', 'rok_produkcji', 'data_pierwszej_rej', 'vin', 'paliwo', 'norma_euro', 'dmc_kg', 'ladownosc_kg', 'sct_krakow', 'skan_dowodu', 'data_badania_tech', 'data_oc', 'ubezpieczyciel', 'przebieg', 'uwagi'], pojazdy);
out['pracownicy.csv'] = writeCsv('pracownicy.csv', ['id', 'imie', 'nazwisko', 'pseudonim', 'status', 'firma', 'umowa', 'stanowisko', 'uczen', 'rola', 'sekcja_domyslna', 'telefon', 'limit_urlopu_dni', 'aliasy', 'uwagi'], pracownicy);
out['brygady_wewnetrzne.csv'] = writeCsv('brygady_wewnetrzne.csv', ['kod', 'sekcja', 'sektor_rejon', 'nazwa_w_rozpisce', 'auto_w_ostatniej_rozpisce', 'kierowca_w_ostatniej_rozpisce', 'pomocnicy_w_ostatniej_rozpisce', 'aktywna', 'uwagi'], brygWew);
out['brygady_mpo.csv'] = writeCsv('brygady_mpo.csv', ['kod', 'numer', 'grupa', 'liczba_zgloszen_2026'], [...brygady.values()].sort((a, b) => a.grupa.localeCompare(b.grupa) || a.numer - b.numer));
out['brygady_mpo_grupy.csv'] = writeCsv('brygady_mpo_grupy.csv', ['grupa', 'opis', 'liczba_brygad', 'liczba_zgloszen_2026', 'przyklady'], [...grupy.values()].sort((a, b) => b.liczba_zgloszen_2026 - a.liczba_zgloszen_2026).map((g) => ({ ...g, opis: '', przyklady: g.przyklady.join(', ') })));
out['odbiorcy_inni.csv'] = writeCsv('odbiorcy_inni.csv', ['nazwa', 'typ', 'liczba_zgloszen_2026'], [...odbiorcy.values()].sort((a, b) => b.liczba_zgloszen_2026 - a.liczba_zgloszen_2026).map((o) => ({ ...o, typ: '' })));
out['dyspozytorzy.csv'] = writeCsv('dyspozytorzy.csv', ['inicjaly', 'imie_nazwisko', 'email', 'liczba_zgloszen_2026'], [...dysp].filter(([k]) => /^[A-ZŁ]{2}$/.test(k)).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ inicjaly: k, liczba_zgloszen_2026: n })));
out['sektory.csv'] = writeCsv('sektory.csv', ['kod', 'nazwa', 'opis'], [{ kod: '1', nazwa: 'Sektor 1' }, { kod: '2', nazwa: 'Sektor 2' }, { kod: '5', nazwa: 'Sektor 5' }]);
out['typy_deklaracji.csv'] = writeCsv('typy_deklaracji.csv', ['kod', 'nazwa'], ['DJ', 'DW', 'DM', 'DB'].map((k) => ({ kod: k, nazwa: '' })));
out['zrodla_zgloszen.csv'] = writeCsv('zrodla_zgloszen.csv', ['kod', 'nazwa'], [
  { kod: 'EMEDIA', nazwa: 'System eMedia (MPO)' }, { kod: 'TELEFON', nazwa: 'Telefon' }, { kod: 'EMAIL', nazwa: 'E-mail' }, { kod: 'SMS', nazwa: 'SMS' }, { kod: 'INNE', nazwa: 'Inne' }]);
out['kategorie_zgloszen.csv'] = writeCsv('kategorie_zgloszen.csv', ['kod', 'nazwa', 'trafien_w_opisach'], [{ kod: 'inne', nazwa: 'Inne', trafien_w_opisach: '' }, ...katCount]);
out['statusy_zgloszen.csv'] = writeCsv('statusy_zgloszen.csv', ['kod', 'nazwa', 'opis'], [
  { kod: 'nowe', nazwa: 'Nowe', opis: 'przyjęte, nieprzypisane' }, { kod: 'przekazane', nazwa: 'Przekazane', opis: 'przypisane brygadzie' },
  { kod: 'w_realizacji', nazwa: 'W realizacji', opis: 'brygada potwierdziła odbiór zgłoszenia' }, { kod: 'zrealizowane', nazwa: 'Zrealizowane', opis: 'odpady odebrane' },
  { kod: 'niezrealizowane', nazwa: 'Niezrealizowane', opis: 'z powodem: brak dostępu, brak odpadów, brak dojazdu…' }, { kod: 'zamkniete', nazwa: 'Zamknięte', opis: 'odpowiedź wysłana do zgłaszającego' }]);
out['powody_niezrealizowania.csv'] = writeCsv('powody_niezrealizowania.csv', ['kod', 'nazwa'], [
  ['brak_odpadow', 'Brak odpadów / pusty pojemnik'], ['brak_dostepu', 'Brak dostępu (zamknięta brama, kod, piloty)'], ['brak_dojazdu', 'Brak dojazdu (remont, zastawione)'],
  ['niewystawione', 'Pojemnik niewystawiony / po terminie'], ['zle_posegregowane', 'Źle posegregowane'], ['uszkodzony_pojemnik', 'Pojemnik uszkodzony'], ['inne', 'Inne']].map(([kod, nazwa]) => ({ kod, nazwa })));
out['sekcje_pracy.csv'] = writeCsv('sekcje_pracy.csv', ['kod', 'nazwa'], [['P', 'Pojemniki'], ['S', 'Śmieciarki'], ['W', 'Worki szkło'], ['BIO', 'Worki bio'], ['N', 'Niepołomice'], ['K', 'Kłaj'], ['B', 'Baza']].map(([kod, nazwa]) => ({ kod, nazwa })));
out['typy_nieobecnosci.csv'] = writeCsv('typy_nieobecnosci.csv', ['kod', 'nazwa', 'odlicza_z_limitu', 'wymaga_akceptacji'], [
  { kod: 'U', nazwa: 'Urlop wypoczynkowy', odlicza_z_limitu: 'tak', wymaga_akceptacji: 'tak' }, { kod: 'UZ', nazwa: 'Urlop na żądanie', odlicza_z_limitu: 'tak', wymaga_akceptacji: 'nie' },
  { kod: 'L4', nazwa: 'Zwolnienie lekarskie', odlicza_z_limitu: 'nie', wymaga_akceptacji: 'nie' }, { kod: 'X', nazwa: 'Nieobecność nagła / nieusprawiedliwiona', odlicza_z_limitu: 'nie', wymaga_akceptacji: 'nie' },
  { kod: 'UB', nazwa: 'Urlop bezpłatny', odlicza_z_limitu: 'nie', wymaga_akceptacji: 'tak' }, { kod: 'O', nazwa: 'Inna usprawiedliwiona (okolicznościowy, opieka)', odlicza_z_limitu: 'nie', wymaga_akceptacji: 'tak' }]);
out['urlopy_import.csv'] = writeCsv('urlopy_import.csv', ['kalendarz', 'wpis', 'od', 'do', 'typ', 'status', 'pracownik_id', 'pracownik'], urlopy.sort((a, b) => a.od.localeCompare(b.od)));

// ───────────── ARKUSZE POPRAWEK do ręcznego uzupełnienia (z podpowiedziami) ─────────────
const btStan = (d) => { if (!d) return 'BRAK DATY'; if (d < today) return 'PRZETERMINOWANE'; const days = (new Date(d) - new Date(today)) / 864e5; return days <= 30 ? `za ${Math.round(days)} dni` : 'OK'; };
const STAN_ORDER = (s) => (s === 'PRZETERMINOWANE' ? 0 : s === 'BRAK DATY' ? 1 : s.startsWith('za') ? 2 : 3);
const popOut = {};
popOut['pojazdy_terminy.csv'] = writePoprawka('pojazdy_terminy.csv',
  ['nr_rej', 'pojazd', 'rodzaj', 'status_w_arkuszu', 'badanie_w_arkuszu', 'stan_badania', 'nowa_data_badania', 'data_oc', 'ubezpieczyciel', 'nowy_status', 'uwagi'], 'nr_rej',
  pojazdy.filter((v) => v.status !== 'sprzedany').map((v) => ({ nr_rej: v.nr_rej || v.id, pojazd: `${v.marka} ${v.model}`.trim(), rodzaj: v.rodzaj, status_w_arkuszu: v.status, badanie_w_arkuszu: v._bt_arkusz, stan_badania: v.rodzaj === 'OSOBOWY' && !v._bt_arkusz ? '' : btStan(v._bt_arkusz) }))
    .sort((a, b) => STAN_ORDER(a.stan_badania) - STAN_ORDER(b.stan_badania) || a.nr_rej.localeCompare(b.nr_rej)),
  ['nowa_data_badania', 'data_oc', 'ubezpieczyciel', 'nowy_status', 'uwagi']);
popOut['osoby_do_wyjasnienia.csv'] = writePoprawka('osoby_do_wyjasnienia.csv', ['pseudonim', 'imie_nazwisko_w_starej_liscie', 'sugestia', 'decyzja', 'pracownik', 'uwagi'], 'pseudonim',
  pracownicy.filter((p) => p.status === 'do_wyjasnienia').map((p) => ({ pseudonim: p.pseudonim, imie_nazwisko_w_starej_liscie: `${p.imie} ${p.nazwisko}`.trim(), sugestia: suggest(`${p.imie} ${p.nazwisko} ${p.pseudonim}`, ['wyrejestrowany', 'do_wyjasnienia']) })),
  ['decyzja', 'pracownik', 'uwagi']);
popOut['pseudonimy_z_rozpiski.csv'] = writePoprawka('pseudonimy_z_rozpiski.csv', ['pseudonim', 'gdzie', 'sugestia', 'pracownik', 'uwagi'], 'pseudonim',
  [...rozUnknownPeople].map(([v, w]) => ({ pseudonim: v, gdzie: w, sugestia: suggest(v) })), ['pracownik', 'uwagi']);
popOut['pseudonimy_nowe.csv'] = writePoprawka('pseudonimy_nowe.csv', ['pracownik', 'firma', 'stanowisko', 'pseudonim', 'uwagi'], 'pracownik',
  pracownicy.filter((p) => p.status === 'aktywny' && !p.pseudonim).map((p) => ({ pracownik: `${p.nazwisko} ${p.imie}`.trim(), firma: p.firma, stanowisko: p.stanowisko })), ['pseudonim', 'uwagi']);
popOut['urlopy_przypisania.csv'] = writePoprawka('urlopy_przypisania.csv', ['wpis', 'liczba', 'sugestia', 'pracownik', 'uwagi'], 'wpis',
  [...unmatched].sort((a, b) => b[1] - a[1]).map(([w, n]) => ({ wpis: w, liczba: n, sugestia: suggest(w) })), ['pracownik', 'uwagi']);

const order = ['Pojazdy', 'Pracownicy', 'Rozpiska', 'Urlopy', 'Zgłoszenia', 'Poprawki'];
issues.sort((a, b) => order.indexOf(a.obszar) - order.indexOf(b.obszar));
out['_raport_jakosci.csv'] = writeCsv('_raport_jakosci.csv', ['obszar', 'problem', 'wartosc', 'gdzie', 'sugestia'], issues);

const summary = {
  pojazdy: pojazdy.length, pojazdy_aktywne: pojazdy.filter((v) => v.status !== 'sprzedany').length,
  pracownicy: pracownicy.length, pracownicy_statusy: Object.fromEntries(['aktywny', 'do_wyjasnienia', 'wyrejestrowany', 'nieaktywny'].map((s) => [s, pracownicy.filter((p) => p.status === s).length])),
  aktywni_z_pseudonimem: pracownicy.filter((p) => p.status === 'aktywny' && p.pseudonim).length,
  brygady_wewnetrzne: brygWew.length, brygady_mpo: brygady.size, grupy_brygad_mpo: [...grupy.keys()].join(','), odbiorcy_inni: odbiorcy.size,
  urlopy_wpisy: urlopy.length, urlopy_dopasowane: urlopy.filter((u) => u.pracownik_id).length,
  problemy: Object.fromEntries(order.map((o) => [o, issues.filter((i) => i.obszar === o).length])),
  przeterminowane_bt: issues.filter((i) => i.problem.startsWith('Przeterminowane')).length,
  pliki: out,
  poprawki: popOut,
};
writeFileSync(new URL('_podsumowanie.json', OUT), JSON.stringify(summary, null, 2), 'utf8');
console.log(JSON.stringify(summary, null, 2));
