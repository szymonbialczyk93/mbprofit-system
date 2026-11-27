import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { zgloszenia, pracownicy } from '@/db/schema';
import { pobierzUzytkownika } from '@/lib/auth';
import { warunki, type Filtry } from '@/lib/zgloszenia';
import { pobierzSlowniki, nazwaZ } from '@/lib/slowniki';
import { nrZgloszenia, statusInfo } from '@/lib/kategorie';

const MAX_WIERSZY = 50000;
const komorka = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  const bezpieczny = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // ochrona przed formułami w Excelu
  return /[;"\n\r]/.test(bezpieczny) ? `"${bezpieczny.replace(/"/g, '""')}"` : bezpieczny;
};
const data = (d: Date | string | null) => {
  if (!d) return '';
  const x = typeof d === 'string' ? new Date(`${d}T12:00:00Z`) : d;
  return x.toLocaleDateString('pl-PL', { timeZone: 'Europe/Warsaw' });
};

/** Eksport zgłoszeń (z filtrami z listy) do CSV otwieranego w Excelu: średnik, UTF-8 z BOM */
export async function GET(req: Request) {
  if (!(await pobierzUzytkownika())) return new Response('Brak dostępu', { status: 403 });
  const p = new URL(req.url).searchParams;
  const f: Filtry = Object.fromEntries(['widok', 'odbiorca', 'sektor', 'kategoria', 'q', 'od', 'do', 'kierowca'].map((k) => [k, p.get(k) ?? undefined]));
  const db = await getDb();
  const [slowniki, rows] = await Promise.all([
    pobierzSlowniki(),
    db.select({ z: zgloszenia, kImie: pracownicy.imie, kNazwisko: pracownicy.nazwisko })
      .from(zgloszenia).leftJoin(pracownicy, eq(pracownicy.id, zgloszenia.kierowcaId))
      .where(warunki(f)).orderBy(desc(zgloszenia.dataPrzyjecia), desc(zgloszenia.id)).limit(MAX_WIERSZY),
  ]);
  const naglowek = ['Nr', 'Data przyjęcia', 'Dyspozytor', 'Zgłaszający', 'Źródło', 'Rodzaj', 'Kategoria', 'Typ deklaracji', 'Sektor', 'Ulica', 'Numer', 'Miejscowość',
    'Opis', 'Uwagi', 'Odbiorca', 'Przekazane do', 'Status', 'Powód niezrealizowania', 'Termin', 'Data realizacji', 'Odpowiedź zwrotna', 'Z importu'];
  const ODB: Record<string, string> = { wewnetrzny: 'MBPROFIT', mpo: 'Brygada MPO', inny: 'Inny' };
  const linie = rows.map(({ z, kImie, kNazwisko }) => [
    nrZgloszenia(z), data(z.dataPrzyjecia), z.dyspozytor, z.zglaszajacy, nazwaZ(slowniki.zrodlo, z.zrodlo), nazwaZ(slowniki.rodzaj, z.rodzaj),
    nazwaZ(slowniki.kategoria, z.kategoria), z.typDeklaracji, z.sektor, z.ulica, z.numer, z.miejscowosc, z.opis, z.uwagi,
    ODB[z.odbiorcaTyp] ?? z.odbiorcaTyp, z.kierowcaId ? `${kNazwisko ?? ''} ${kImie ?? ''}`.trim() : z.odbiorcaKod,
    statusInfo(z.status).nazwa, z.powod ? nazwaZ(slowniki.powod, z.powod) : '', data(z.termin), data(z.dataRealizacji), z.odpowiedz, z.zImportu ? 'tak' : '',
  ].map(komorka).join(';'));
  const tresc = '﻿' + [naglowek.join(';'), ...linie].join('\r\n') + '\r\n';
  const nazwa = `zgloszenia-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(tresc, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nazwa}"`, 'Cache-Control': 'no-store' } });
}
