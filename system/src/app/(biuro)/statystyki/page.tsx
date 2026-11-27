import { sql, and, gte, lte, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { zgloszenia } from '@/db/schema';
import { pobierzSlowniki, nazwaZ } from '@/lib/slowniki';
import { OTWARTE } from '@/lib/kategorie';
import { warunekZalegle, dzisISO } from '@/lib/zgloszenia';
import { Slupki, Kafel } from '@/components/slupki';

export const metadata = { title: 'Statystyki' };

const MIESIACE = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

export default async function Statystyki(props: PageProps<'/statystyki'>) {
  const sp = await props.searchParams;
  const od = (typeof sp.od === 'string' && sp.od) || dzisISO(-365);
  const doD = (typeof sp.do === 'string' && sp.do) || dzisISO();
  const db = await getDb();
  const okres = and(gte(zgloszenia.dataPrzyjecia, new Date(od)), lte(zgloszenia.dataPrzyjecia, new Date(`${doD}T23:59:59`)));
  const grupuj = async (kol: ReturnType<typeof sql>, warunek = okres) =>
    (await db.select({ k: sql<string>`${kol}`, n: sql<number>`count(*)::int` }).from(zgloszenia).where(warunek).groupBy(sql`1`).orderBy(sql`2 desc`))
      .map((r) => ({ k: r.k ?? '', n: r.n }));

  const [slowniki, [kpi], [teraz], mies, sektory, kategorie, odbiorcy, brygady, adresy, dysp, powody] = await Promise.all([
    pobierzSlowniki(),
    db.select({
      razem: sql<number>`count(*)::int`,
      zreal: sql<number>`count(*) filter (where status = 'zrealizowane')::int`,
      niezreal: sql<number>`count(*) filter (where status = 'niezrealizowane')::int`,
      sredniCzas: sql<number>`avg(data_realizacji - (data_przyjecia at time zone 'Europe/Warsaw')::date) filter (where status = 'zrealizowane' and data_realizacji is not null and data_realizacji >= (data_przyjecia at time zone 'Europe/Warsaw')::date)`,
      wTymSamDzien: sql<number>`count(*) filter (where status = 'zrealizowane' and data_realizacji <= (data_przyjecia at time zone 'Europe/Warsaw')::date + 1)::int`,
    }).from(zgloszenia).where(okres),
    db.select({ otwarte: sql<number>`count(*) filter (where ${inArray(zgloszenia.status, OTWARTE)})::int`, zalegle: sql<number>`count(*) filter (where ${warunekZalegle()})::int` }).from(zgloszenia),
    db.select({ m: sql<string>`to_char(data_przyjecia at time zone 'Europe/Warsaw', 'YYYY-MM')`, n: sql<number>`count(*)::int` }).from(zgloszenia).where(okres).groupBy(sql`1`).orderBy(sql`1`),
    grupuj(sql`nullif(sektor, '')`),
    grupuj(sql`nullif(kategoria, '')`),
    grupuj(sql`odbiorca_typ`),
    grupuj(sql`unnest(string_to_array(nullif(odbiorca_kod, ''), '/'))`, and(okres, sql`odbiorca_typ = 'mpo'`)),
    grupuj(sql`upper(trim(ulica)) || ' ' || upper(trim(numer))`),
    grupuj(sql`nullif(dyspozytor, '')`),
    grupuj(sql`nullif(powod, '')`, and(okres, sql`status = 'niezrealizowane'`)),
  ]);
  const zWynikiem = kpi.zreal + kpi.niezreal;
  const proc = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
  const ODB: Record<string, string> = { wewnetrzny: 'MBPROFIT (nasi)', mpo: 'Brygady MPO', inny: 'Inni (BOK, dział MPO…)' };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="mr-auto text-xl font-semibold">Statystyki zgłoszeń</h1>
        <form className="flex items-end gap-2">
          <div><label className="etykieta" htmlFor="od">Od</label><input id="od" name="od" type="date" className="pole" defaultValue={od} /></div>
          <div><label className="etykieta" htmlFor="do">Do</label><input id="do" name="do" type="date" className="pole" defaultValue={doD} /></div>
          <button className="przycisk-jasny">Pokaż</button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Kafel etykieta="Zgłoszeń w okresie" wartosc={kpi.razem.toLocaleString('pl-PL')} />
        <Kafel etykieta="Zrealizowane" wartosc={proc(kpi.zreal, zWynikiem)} pod={`z ${zWynikiem.toLocaleString('pl-PL')} z wynikiem`} />
        <Kafel etykieta="Do 1 dnia" wartosc={proc(kpi.wTymSamDzien, kpi.zreal)} pod="zrealizowanych w dniu zgłoszenia lub następnym" />
        <Kafel etykieta="Średni czas realizacji" wartosc={kpi.sredniCzas != null ? `${Number(kpi.sredniCzas).toFixed(1)} dnia` : '—'} />
        <Kafel etykieta="Otwarte teraz" wartosc={String(teraz.otwarte)} />
        <Kafel etykieta="Zaległe teraz" wartosc={String(teraz.zalegle)} pod="po terminie" />
      </div>

      <Slupki tytul="Zgłoszenia według miesięcy" dane={mies.map((m) => ({ etykieta: `${MIESIACE[Number(m.m.slice(5)) - 1]} ${m.m.slice(0, 4)}`, wartosc: m.n }))} max={24} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Slupki tytul="Według kategorii" opis="kategoria przypisana automatycznie z opisu przy imporcie — dyspozytor może ją zmienić" dane={kategorie.map((r) => ({ etykieta: r.k ? nazwaZ(slowniki.kategoria, r.k) : '(brak)', wartosc: r.n }))} />
        <Slupki tytul="Według sektora" dane={sektory.map((r) => ({ etykieta: r.k ? `Sektor ${r.k}` : '(brak)', wartosc: r.n }))} />
        <Slupki tytul="Komu przekazano" dane={odbiorcy.map((r) => ({ etykieta: ODB[r.k] ?? r.k, wartosc: r.n }))} />
        <Slupki tytul="Brygady MPO z największą liczbą zgłoszeń" dane={brygady.map((r) => ({ etykieta: r.k, wartosc: r.n }))} />
        <Slupki tytul="Adresy powtarzające się" opis="te same adresy zgłaszane wielokrotnie — kandydaci do wyjaśnienia z MPO lub mieszkańcami" dane={adresy.filter((r) => r.n > 1 && r.k.trim()).map((r) => ({ etykieta: r.k, wartosc: r.n }))} />
        <Slupki tytul="Przyjęte przez dyspozytora" dane={dysp.map((r) => ({ etykieta: r.k ? nazwaZ(slowniki.dyspozytor, r.k) : '(brak)', wartosc: r.n }))} />
        <Slupki tytul="Powody niezrealizowania" dane={powody.map((r) => ({ etykieta: r.k ? nazwaZ(slowniki.powod, r.k) : '(nie podano)', wartosc: r.n }))} />
      </div>
    </div>
  );
}
