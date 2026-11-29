// Zakłada bazę, importuje słowniki (../dane/slowniki/*.csv) i dziennik zgłoszeń (../dane/zrodla/dziennik.json),
// tworzy konto administratora. Uruchom: npm run db:setup   (przy działającym `npm run dev` najpierw go zatrzymaj)
// Ponowne uruchomienie: słowniki są aktualizowane, zgłoszenia importowane tylko do pustej tabeli.
import './env';
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { createDb, migrateDb } from '../src/db/client';
import * as s from '../src/db/schema';
import { hashHasla, losoweHaslo } from '../src/lib/hasla';
import { zgadnijKategorie } from '../src/lib/kategorie';
import { dniRobocze } from '../src/lib/dni-robocze';

const DANE = path.resolve(process.cwd(), '..', 'dane');
const t = (v: unknown) => (v ?? '').toString().replace(/\s+/g, ' ').trim();

function readCsv(file: string): Record<string, string>[] {
  const p = path.join(DANE, 'slowniki', file);
  if (!existsSync(p)) { console.warn('  brak pliku', file); return []; }
  const text = readFileSync(p, 'utf8').replace(/^﻿/, '');
  const rows: string[][] = []; let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ';') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [h, ...rest] = rows.filter((r) => r.some((c) => c.trim()));
  return rest.map((r) => Object.fromEntries(h.map((k, i) => [k, (r[i] ?? '').trim()])));
}
const d = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

async function main() {
  const db = await createDb();
  console.log('1/4 migracje…');
  await migrateDb(db);

  console.log('2/4 słowniki…');
  const prac = readCsv('pracownicy.csv');
  // Baza jest źródłem prawdy: istniejących pracowników i pojazdów nie nadpisujemy (zmiany z aplikacji by przepadły).
  // Pełne nadpisanie danymi z CSV tylko świadomie: npm run db:setup -- --nadpisz
  const nadpisz = process.argv.includes('--nadpisz');
  for (const p of prac) {
    const v = { imie: p.imie, nazwisko: p.nazwisko, pseudonim: p.pseudonim, status: p.status || 'aktywny', firma: p.firma ?? '', umowa: p.umowa ?? '', stanowisko: p.stanowisko ?? '', rola: p.rola ?? '', telefon: p.telefon ?? '', aliasy: p.aliasy ?? '' };
    const q = db.insert(s.pracownicy).values({ id: p.id, ...v });
    await (nadpisz ? q.onConflictDoUpdate({ target: s.pracownicy.id, set: v }) : q.onConflictDoNothing());
  }
  const poj = readCsv('pojazdy.csv');
  for (const p of poj) {
    const v = { nrRej: p.nr_rej, marka: p.marka, model: p.model, rodzaj: p.rodzaj, firma: p.firma, status: p.status, zadanie: p.zadanie, rokProdukcji: p.rok_produkcji, vin: p.vin, paliwo: p.paliwo, dataBadania: d(p.data_badania_tech), dataOc: d(p.data_oc), ubezpieczyciel: p.ubezpieczyciel, uwagi: p.uwagi };
    const q = db.insert(s.pojazdy).values({ id: p.id, ...v });
    await (nadpisz ? q.onConflictDoUpdate({ target: s.pojazdy.id, set: v }) : q.onConflictDoNothing());
  }
  if (!nadpisz) console.log('   (istniejący pracownicy i pojazdy bez zmian — nowi dodani)');
  for (const b of readCsv('brygady_mpo.csv')) await db.insert(s.brygadyMpo).values({ kod: b.kod, grupa: b.grupa }).onConflictDoNothing();
  const slow: { typ: string; kod: string; nazwa: string }[] = [
    ...readCsv('sektory.csv').map((r) => ({ typ: 'sektor', kod: r.kod, nazwa: r.nazwa })),
    ...readCsv('typy_deklaracji.csv').map((r) => ({ typ: 'typ_deklaracji', kod: r.kod, nazwa: r.nazwa || r.kod })),
    ...readCsv('zrodla_zgloszen.csv').map((r) => ({ typ: 'zrodlo', kod: r.kod, nazwa: r.nazwa })),
    ...readCsv('kategorie_zgloszen.csv').map((r) => ({ typ: 'kategoria', kod: r.kod, nazwa: r.nazwa })),
    ...readCsv('powody_niezrealizowania.csv').map((r) => ({ typ: 'powod', kod: r.kod, nazwa: r.nazwa })),
    { typ: 'rodzaj', kod: 'brak_odbioru', nazwa: 'Brak odbioru' }, { typ: 'rodzaj', kod: 'inne', nazwa: 'Inne' },
    ...readCsv('dyspozytorzy.csv').map((r) => ({ typ: 'dyspozytor', kod: r.inicjaly, nazwa: r.imie_nazwisko || r.inicjaly })),
  ];
  let k = 0;
  for (const r of slow) await db.insert(s.slownik).values({ ...r, kolejnosc: k++ }).onConflictDoNothing();
  console.log(`   pracownicy ${prac.length}, pojazdy ${poj.length}, słowniki ${slow.length}`);

  console.log('3/4 dziennik zgłoszeń…');
  const [{ n }] = ((await db.execute(sql`select count(*)::int as n from zgloszenia`)) as unknown as { rows: { n: number }[] }).rows;
  const dzPath = path.join(DANE, 'zrodla', 'dziennik.json');
  if (n > 0) console.log(`   pominięto — w bazie jest już ${n} zgłoszeń`);
  else if (!existsSync(dzPath)) console.log('   brak pliku dziennik.json — pominięto');
  else await importDziennika(db, dzPath);

  console.log('   urlopy z TeamUp…');
  const [{ u }] = ((await db.execute(sql`select count(*)::int as u from nieobecnosci`)) as unknown as { rows: { u: number }[] }).rows;
  if (u > 0) console.log(`   pominięto — w bazie jest już ${u} wpisów nieobecności`);
  else {
    const ids = new Set(prac.map((p) => p.id));
    const TYP: Record<string, string> = { urlop: 'U', L4: 'L4', nieobecnosc_nagla: 'X' };
    const wiersze = readCsv('urlopy_import.csv').filter((r) => r.pracownik_id && ids.has(r.pracownik_id) && d(r.od) && d(r.do));
    const rows = wiersze.map((r) => ({
      pracownikId: r.pracownik_id, typ: TYP[r.typ] ?? 'U', od: r.od, do: r.do < r.od ? r.od : r.do, dni: dniRobocze(r.od, r.do < r.od ? r.od : r.do),
      status: r.status === 'wniosek' ? 'wniosek' : 'zatwierdzony', uwagi: `TeamUp: ${r.wpis}`, zrodlo: 'import', utworzyl: 'import TeamUp',
    }));
    if (rows.length) await db.insert(s.nieobecnosci).values(rows);
    console.log(`   zaimportowano ${rows.length} wpisów (pominięto ${readCsv('urlopy_import.csv').length - rows.length} bez przypisanego pracownika)`);
  }

  console.log('   flota: terminy i przebiegi…');
  const [{ tt }] = ((await db.execute(sql`select count(*)::int as tt from pojazdy_terminy`)) as unknown as { rows: { tt: number }[] }).rows;
  if (tt === 0) {
    const auta = await db.select().from(s.pojazdy);
    const wpisy = auta.flatMap((a) => [
      ...(a.dataBadania ? [{ pojazdId: a.id, typ: 'BT', dataDo: a.dataBadania, utworzyl: 'import ze spisu floty' }] : []),
      ...(a.dataOc ? [{ pojazdId: a.id, typ: 'OC', dataDo: a.dataOc, firma: a.ubezpieczyciel, utworzyl: 'import ze spisu floty' }] : []),
    ]);
    if (wpisy.length) await db.insert(s.pojazdyTerminy).values(wpisy);
    console.log(`   przeniesiono ${wpisy.length} terminów do historii`);
  } else console.log(`   pominięto terminy — w bazie jest już ${tt}`);
  let przeb = 0;
  for (const p of poj) {
    const km = parseInt((p.przebieg ?? '').replace(/\D/g, ''), 10);
    if (Number.isFinite(km) && km > 0) {
      const r = await db.update(s.pojazdy).set({ przebieg: km, dmc: p.dmc_kg ?? '' }).where(sql`${s.pojazdy.id} = ${p.id} and ${s.pojazdy.przebieg} is null`).returning({ id: s.pojazdy.id });
      przeb += r.length;
    }
  }
  if (przeb) console.log(`   uzupełniono przebieg dla ${przeb} pojazdów`);

  console.log('   rozpiska z Excela…');
  await importRozpiski(db);

  console.log('4/4 konto administratora…');
  const [{ c }] = ((await db.execute(sql`select count(*)::int as c from uzytkownicy`)) as unknown as { rows: { c: number }[] }).rows;
  if (c === 0) {
    const haslo = losoweHaslo();
    await db.insert(s.uzytkownicy).values({ login: 'admin', nazwa: 'Administrator', inicjaly: 'ADM', rola: 'admin', hasloHash: hashHasla(haslo) });
    appendFileSync(path.resolve(process.cwd(), '.env.local'), `\n# Konto startowe utworzone ${new Date().toISOString().slice(0, 10)} — po pierwszym logowaniu zmień hasło i usuń te linie\nADMIN_LOGIN=admin\nADMIN_HASLO_STARTOWE=${haslo}\n`);
    console.log('   utworzono konto „admin” — hasło startowe zapisano w pliku system/.env.local');
  } else console.log('   konto już istnieje');
  console.log('Gotowe.');
  process.exit(0);
}

async function importDziennika(db: Awaited<ReturnType<typeof createDb>>, file: string) {
  const json = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''));
  const rows: { row: number; cells: Record<string, string> }[] = [].concat(json['Zgłoszenia 2026']).filter((r: { row: number }) => r.row > 1);
  const mpo = new Set((await db.select().from(s.brygadyMpo)).map((b) => b.kod));
  const BRYG = /^(\d{1,3})\s*([A-ZŁ]{1,4})$/;
  // daty w arkuszu bez roku („01.12”): bierzemy najpóźniejszy rok, w którym data nie wypada w przyszłości
  // (dziennik obejmuje ostatnie 12 miesięcy)
  const now = Date.now();
  const jutro = now + 864e5;
  const rokDla = (mies: number, dzien: number) => { let y = new Date().getFullYear(); while (Date.UTC(y, mies - 1, dzien) > jutro) y--; return y; };
  let rok = new Date().getFullYear(), prevMies = 0;
  const nrNaRok = new Map<number, number>();
  const batch: (typeof s.zgloszenia.$inferInsert)[] = [];
  for (const r of rows) {
    const c = r.cells;
    const m = t(c.B).match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?/);
    if (!m && !t(c.I) && !t(c.K)) continue;
    let dataP: Date;
    if (m) {
      const dzien = Number(m[1]), mies = Number(m[2]);
      rok = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : rokDla(mies, dzien);
      prevMies = mies;
      dataP = new Date(Date.UTC(rok, mies - 1, dzien, 8, 0));
    } else dataP = new Date(Date.UTC(rok, Math.max(prevMies - 1, 0), 1, 8));
    const y = dataP.getUTCFullYear();
    const nr = (nrNaRok.get(y) ?? 0) + 1; nrNaRok.set(y, nr);

    const mr = t(c.O).match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?/);
    let dataReal: string | null = null;
    if (mr) {
      let ry = mr[3] ? Number(mr[3].length === 2 ? '20' + mr[3] : mr[3]) : y;
      if (!mr[3] && Number(mr[2]) < dataP.getUTCMonth() + 1) ry++; // realizacja w styczniu po zgłoszeniu z grudnia
      dataReal = `${ry}-${mr[2].padStart(2, '0')}-${mr[1].padStart(2, '0')}`;
    }
    const zr = t(c.P).toUpperCase();
    const odb = t(c.N).toUpperCase().replace(/(\d+\s*[A-ZŁ]+)\s+(?=\d)/g, '$1/');
    const parts = odb.split(/[\/,+]/).map((x) => x.trim()).filter(Boolean);
    const kody = parts.map((p) => p.match(BRYG)).filter(Boolean).map((mm) => `${Number(mm![1])}${mm![2]}`);
    let odbiorcaTyp = 'wewnetrzny', odbiorcaKod = '';
    if (parts.length && kody.length === parts.length && kody.every((k) => mpo.has(k))) { odbiorcaTyp = 'mpo'; odbiorcaKod = kody.join('/'); }
    else if (/^PR[OI]FIT$/.test(odb)) { odbiorcaTyp = 'wewnetrzny'; }
    else if (odb) { odbiorcaTyp = 'inny'; odbiorcaKod = t(c.N); }

    let status = 'nowe', uwagiImp = '';
    if (/TAK/.test(zr)) status = 'zrealizowane';
    else if (zr === 'NIE') status = 'niezrealizowane';
    else if (dataReal) status = 'zrealizowane';
    else if (now - dataP.getTime() > 14 * 864e5) { status = 'zamkniete'; uwagiImp = 'import: brak statusu w arkuszu'; }
    else if (odb) status = 'przekazane';

    const rodzajRaw = t(c.F).toLowerCase();
    batch.push({
      rok: y, nr, dataPrzyjecia: dataP, dyspozytor: t(c.C).replace(/[^A-ZĄĆĘŁŃÓŚŹŻ]/gi, '').toUpperCase(),
      zglaszajacy: t(c.D) || 'MPO', zrodlo: t(c.E).toUpperCase() === 'EMEDIA' ? 'EMEDIA' : 'INNE',
      rodzaj: rodzajRaw.startsWith('brak') ? 'brak_odbioru' : 'inne', kategoria: zgadnijKategorie(t(c.K)),
      typDeklaracji: ['DJ', 'DW', 'DM', 'DB'].includes(t(c.G).toUpperCase()) ? t(c.G).toUpperCase() : '',
      sektor: /^\d$/.test(t(c.H)) ? t(c.H) : '', ulica: t(c.I), numer: t(c.J), opis: t(c.K),
      uwagi: [t(c.L), uwagiImp].filter(Boolean).join(' | '), odpowiedz: t(c.M),
      odbiorcaTyp, odbiorcaKod, status, dataRealizacji: dataReal, zImportu: true, utworzono: dataP, zmieniono: dataP,
    });
  }
  for (let i = 0; i < batch.length; i += 500) await db.insert(s.zgloszenia).values(batch.slice(i, i + 500));
  const stat = batch.reduce<Record<string, number>>((a, b) => ((a[b.status!] = (a[b.status!] ?? 0) + 1), a), {});
  console.log(`   zaimportowano ${batch.length} zgłoszeń`, stat, 'lata:', Object.fromEntries(nrNaRok));
}

/** Ostatnia rozpiska z arkusza „Dzienna rozpiska” → pierwsza rozpiska w systemie (szablon do kopiowania) */
async function importRozpiski(db: Awaited<ReturnType<typeof createDb>>) {
  const [{ r }] = ((await db.execute(sql`select count(*)::int as r from rozpiski`)) as unknown as { rows: { r: number }[] }).rows;
  const plik = path.join(DANE, 'zrodla', 'rozpiska.json');
  if (r > 0) return console.log(`   pominięto — w bazie jest już ${r} rozpisek`);
  if (!existsSync(plik)) return console.log('   brak pliku rozpiska.json — pominięto');
  const arkusz: { row: number; cells: Record<string, string> }[] = [].concat(JSON.parse(readFileSync(plik, 'utf8').replace(/^﻿/, ''))['Dzienna rozpiska']);
  const c = (row: number, col: string) => t(arkusz.find((x) => x.row === row)?.cells[col]);
  const fold = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/gi, 'l').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ludzie = await db.select().from(s.pracownicy);
  const auta = await db.select().from(s.pojazdy);
  const idx = new Map<string, string[]>();
  const dodaj = (k: string, id: string) => { if (k) idx.set(k, [...new Set([...(idx.get(k) ?? []), id])]); };
  for (const p of ludzie.filter((x) => x.status !== 'wyrejestrowany')) {
    dodaj(fold(p.pseudonim), p.id); dodaj(fold(p.nazwisko + p.imie), p.id); dodaj(fold(p.imie + p.nazwisko), p.id);
    for (const a of p.aliasy.split(' | ')) dodaj(fold(a), p.id);
  }
  const nierozpoznani: string[] = [];
  const osoba = (v: string) => { if (!v) return null; const h = idx.get(fold(v)); if (h?.length === 1) return h[0]; nierozpoznani.push(v); return null; };
  const auto = (v: string) => { const k = v.toUpperCase().replace(/[^A-Z0-9]/g, ''); return (k && auta.find((a) => a.nrRej.replace(/[^A-Z0-9]/g, '') === k)?.id) || null; };
  const data = excelNaDate(c(2, 'B')) ?? new Date().toISOString().slice(0, 10);
  type W = { sekcja: string; nazwa: string; a?: string; k?: string; p: string[] };
  const w: W[] = [];
  for (let row = 5; row <= 18; row++) if (c(row, 'C')) w.push({ sekcja: 'P', nazwa: c(row, 'C'), a: c(row, 'D'), k: c(row, 'E'), p: [c(row, 'F')] });
  for (let row = 5; row <= 7; row++) if (c(row, 'I')) w.push({ sekcja: 'S', nazwa: c(row, 'I'), a: c(row, 'J'), k: c(row, 'K'), p: [c(row, 'L'), c(row, 'M')] });
  for (let row = 13; row <= 15; row++) if (c(row, 'J')) w.push({ sekcja: 'N', nazwa: '', a: c(row, 'J'), k: c(row, 'K'), p: [c(row, 'L')] });
  for (let row = 5; row <= 7; row++) if (c(row, 'P')) w.push({ sekcja: 'K', nazwa: '', a: c(row, 'P'), k: c(row, 'Q'), p: [c(row, 'R')] });
  for (let row = 12; row <= 14; row++) if (c(row, 'P') || c(row, 'Q')) w.push({ sekcja: 'B', nazwa: '', k: c(row, 'P'), p: [c(row, 'Q')] });
  for (let row = 22; row <= 24; row++) if (c(row, 'B')) w.push({ sekcja: 'W', nazwa: c(row, 'C') || c(row, 'B'), a: c(row, 'D'), k: c(row, 'E'), p: [c(row, 'F')] });
  for (let row = 22; row <= 28; row++) if (c(row, 'I')) w.push({ sekcja: 'BIO', nazwa: c(row, 'I'), a: c(row, 'J'), k: c(row, 'K'), p: [c(row, 'L')] });
  for (let row = 24; row <= 29; row++) if (c(row, 'P') || c(row, 'Q')) w.push({ sekcja: 'I', nazwa: '', k: c(row, 'P'), p: [c(row, 'Q'), c(row, 'R'), c(row, 'S')] });
  await db.insert(s.rozpiski).values({ data, zmienil: 'import z Excela', uwagi: 'zaimportowano z Rozpiska_MB_FIX.xlsx' });
  const kol = new Map<string, number>();
  const rows = w.map((x) => {
    const k = (kol.get(x.sekcja) ?? 0) + 1; kol.set(x.sekcja, k);
    const nier: string[] = [];
    const os = (v?: string) => { const id = osoba(v ?? ''); if (v && !id) nier.push(v); return id; };
    const kier = os(x.k); const [p1, p2, p3] = [os(x.p[0]), os(x.p[1]), os(x.p[2])];
    const a = x.a ? auto(x.a) : null;
    return { data, sekcja: x.sekcja, kolejnosc: k, nazwa: x.nazwa, pojazdId: a, kierowcaId: kier, pomocnik1Id: p1, pomocnik2Id: p2, pomocnik3Id: p3,
      uwagi: [nier.length && `nierozpoznani: ${nier.join(', ')}`, x.a && !a && `auto: ${x.a}`].filter(Boolean).join('; ') };
  });
  if (rows.length) await db.insert(s.rozpiskaPozycje).values(rows);
  console.log(`   zaimportowano rozpiskę z ${data}: ${rows.length} wierszy; nierozpoznane osoby: ${[...new Set(nierozpoznani)].join(', ') || 'brak'}`);
}

function excelNaDate(v: string) {
  const n = Number(v);
  return n > 20000 && n < 80000 ? new Date(Math.round((n - 25569) * 864e5)).toISOString().slice(0, 10) : null;
}

main().catch((e) => { console.error(e); process.exit(1); });
