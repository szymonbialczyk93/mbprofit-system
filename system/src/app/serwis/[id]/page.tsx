import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdy, naprawy, usterki, pojazdyPliki } from '@/db/schema';
import { wymagajSerwisu } from '@/lib/auth';
import { KATEGORIE_NAPRAW, OTWARTE_USTERKI, POZA_FLOTA, nazwaKategorii, stanTerminu, zl } from '@/lib/flota';
import { otwarteWizyty, statusWizyty, granicaUsuwaniaWpisu } from '@/lib/serwis';
import { fmtData, fmtDataCzas, dzisISO } from '@/lib/zgloszenia';
import { UsterkaDodatki } from '@/components/usterka-dodatki';
import { FormPrzyjecie, FormWpis } from '../formularze';
import { przegladyPojazdow } from '@/lib/przeglady';
import { KOLOR_STANU, nazwaPrzegladu, czynnosciZTekstu } from '@/lib/przeglady-stan';
import { zmienStan, usunWpis } from '../actions';

export const metadata = { title: 'Serwis — pojazd' };

export default async function SerwisPojazd(props: PageProps<'/serwis/[id]'>) {
  const u = await wymagajSerwisu();
  const { id } = await props.params;
  const db = await getDb();
  const [p] = await db.select().from(pojazdy).where(eq(pojazdy.id, id));
  if (!p || POZA_FLOTA.includes(p.status) || p.ukryty) notFound();
  const [[wizyta], historia, otwarte] = await Promise.all([
    otwarteWizyty([id]),
    db.select().from(naprawy).where(eq(naprawy.pojazdId, id)).orderBy(desc(naprawy.data), desc(naprawy.id)),
    // bez danych kierowcy (kto zgłosił, lokalizacja GPS) — serwis widzi tylko opis i zdjęcia
    db.select({ id: usterki.id, opis: usterki.opis, pilne: usterki.pilne, status: usterki.status, utworzono: usterki.utworzono })
      .from(usterki).where(and(eq(usterki.pojazdId, id), inArray(usterki.status, OTWARTE_USTERKI))).orderBy(desc(usterki.utworzono)),
  ]);
  const przeglady = (await przegladyPojazdow([id])).get(id) ?? [];
  const idsUsterek = otwarte.map((x) => x.id);
  const mojeWpisy = historia.filter((n) => n.serwisId === u.id).map((n) => n.id);
  // tylko zdjęcia otwartych usterek i pliki własnych wpisów (bez polis, dowodów, faktur innych serwisów)
  const pliki = idsUsterek.length || mojeWpisy.length
    ? await db.select({ id: pojazdyPliki.id, nazwa: pojazdyPliki.nazwa, usterkaId: pojazdyPliki.usterkaId, naprawaId: pojazdyPliki.naprawaId }).from(pojazdyPliki)
      .where(or(idsUsterek.length ? inArray(pojazdyPliki.usterkaId, idsUsterek) : undefined, mojeWpisy.length ? inArray(pojazdyPliki.naprawaId, mojeWpisy) : undefined))
    : [];
  const zdjeciaUsterki = (uid: number) => pliki.filter((f) => f.usterkaId === uid);
  const plikiWpisu = (nid: number) => (mojeWpisy.includes(nid) ? pliki.filter((f) => f.naprawaId === nid) : []);
  const bt = stanTerminu(p.dataBadania);
  const doUsuniecia = granicaUsuwaniaWpisu().getTime();
  const dane: [string, string | number | null][] = [
    ['VIN', p.vin], ['Rok produkcji', p.rokProdukcji], ['Rodzaj', p.rodzaj], ['Paliwo', p.paliwo], ['DMC', p.dmc],
    ['Przebieg', p.przebieg ? `${p.przebieg.toLocaleString('pl-PL')} km${p.przebiegData ? ` (${fmtData(p.przebiegData)})` : ''}` : null],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/serwis" className="text-sm text-zinc-500 hover:underline">← Pojazdy</Link>
        <h1 className="text-2xl font-semibold">{p.nrRej || p.id}</h1>
        <span className="text-zinc-600">{p.marka} {p.model}</span>
      </div>

      <section className="karta grid gap-3 p-4 text-sm sm:grid-cols-4">
        {dane.filter(([, v]) => v).map(([k, v]) => <div key={k}><p className="text-xs text-zinc-500">{k}</p><p className="font-medium">{v}</p></div>)}
        <div><p className="text-xs text-zinc-500">Badanie techniczne</p><p className="font-medium">{p.dataBadania ? fmtData(p.dataBadania) : '—'}</p>{p.dataBadania && <p className={`text-xs ${bt.kolor}`}>{bt.tekst}</p>}</div>
      </section>

      <section className="karta p-4">
        <h2 className="mb-2 text-sm font-semibold">Pobyt w serwisie</h2>
        {!wizyta && <FormPrzyjecie pojazdId={p.id} />}
        {wizyta && wizyta.serwisId !== u.id && <p className="text-sm text-zinc-600">Auto jest obecnie w innym serwisie. Możesz przeglądać historię i dopisywać prace.</p>}
        {wizyta && wizyta.serwisId === u.id && (
          <div className="space-y-2 text-sm">
            <p><span className={`rounded-full px-2 py-0.5 text-xs ${statusWizyty(wizyta.status).kolor}`}>{statusWizyty(wizyta.status).nazwa}</span>
              <span className="ml-2 text-zinc-500">przyjęte {fmtDataCzas(wizyta.przyjeto)}{wizyta.gotowe && ` · gotowe ${fmtDataCzas(wizyta.gotowe)}`}</span></p>
            {wizyta.opis && <p>{wizyta.opis}</p>}
            <form action={zmienStan} className="flex flex-wrap gap-2">
              <input type="hidden" name="wizyta" value={wizyta.id} />
              {wizyta.status === 'w_serwisie'
                ? <button name="status" value="gotowy" className="przycisk">✓ Gotowe do odbioru</button>
                : <button name="status" value="w_serwisie" className="przycisk-jasny">Cofnij: jeszcze w naprawie</button>}
            </form>
            <p className="text-xs text-zinc-500">Po „gotowe do odbioru” biuro MBPROFIT potwierdza odbiór i auto wraca do pracy.</p>
          </div>
        )}
      </section>

      {przeglady.length > 0 && (
        <section className="karta p-4">
          <h2 className="mb-2 text-sm font-semibold">Przeglądy okresowe</h2>
          <ul className="space-y-1 text-sm">
            {przeglady.map((x) => (
              <li key={x.typ} className="flex flex-wrap gap-x-3">
                <span className="w-56 font-medium">{nazwaPrzegladu(x.typ)}</span>
                <span className="text-zinc-500">{[x.interwalKm && `co ${x.interwalKm.toLocaleString('pl-PL')} km`, x.interwalMies && `co ${x.interwalMies} mies.`].filter(Boolean).join(' / ')}{x.ostatnia && ` · ostatnio ${fmtData(x.ostatnia.data)}${x.ostatnia.km !== null ? ` (${x.ostatnia.km.toLocaleString('pl-PL')} km)` : ''}`}</span>
                {x.stan && <span className={KOLOR_STANU[x.stan.kod]}>{x.stan.tekst}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-zinc-500">Wykonaną wymianę zaznacz we wpisie poniżej — licznik przeglądu zacznie się od nowa.</p>
        </section>
      )}

      <section className="karta p-4">
        <h2 className="mb-2 text-sm font-semibold">Otwarte usterki {otwarte.length > 0 && <span className="text-rose-700">({otwarte.length})</span>}</h2>
        <ul className="divide-y divide-zinc-100">
          {otwarte.map((x) => (
            <li key={x.id} className="py-2 text-sm">
              {x.pilne && <span className="mr-2 rounded bg-rose-600 px-1.5 text-xs font-semibold text-white">PILNE</span>}
              {x.opis} <span className="text-xs text-zinc-500">· zgłoszona {fmtData(x.utworzono.toISOString().slice(0, 10))}</span>
              <UsterkaDodatki zdjecia={zdjeciaUsterki(x.id)} lat={null} lng={null} dokladnosc={null} />
            </li>
          ))}
          {!otwarte.length && <li className="py-1 text-sm text-zinc-500">Brak otwartych usterek.</li>}
        </ul>
      </section>

      <section className="karta p-4">
        <h2 className="mb-3 text-sm font-semibold">Dodaj wpis do historii serwisowej</h2>
        <FormWpis pojazdId={p.id} kategorie={KATEGORIE_NAPRAW} usterki={otwarte.map((x) => ({ id: x.id, opis: x.opis }))} dzis={dzisISO()} />
      </section>

      <section className="karta p-4">
        <h2 className="mb-3 text-sm font-semibold">Historia serwisowa</h2>
        <ul className="divide-y divide-zinc-100">
          {historia.map((n) => {
            const moj = n.serwisId === u.id;
            return (
              <li key={n.id} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <b>{fmtData(n.data)}</b>
                  <span className="text-xs text-zinc-500">{nazwaKategorii(n.kategoria)}</span>
                  {czynnosciZTekstu(n.czynnosci).map((c) => <span key={c} className="rounded bg-emerald-50 px-1 text-xs text-emerald-800">✓ {nazwaPrzegladu(c)}</span>)}
                  {n.przebieg && <span className="text-xs text-zinc-500">{n.przebieg.toLocaleString('pl-PL')} km</span>}
                  {moj ? <span className="text-xs text-marka">Twój wpis{n.kosztNetto && ` · ${zl(n.kosztNetto)} netto`}{n.nrFaktury && ` · FV ${n.nrFaktury}`}</span> : <span className="text-xs text-zinc-400">{n.serwisId ? 'inny serwis' : 'wpis MBPROFIT'}</span>}
                  {moj && n.utworzono.getTime() > doUsuniecia && (
                    <form action={usunWpis} className="ml-auto"><input type="hidden" name="id" value={n.id} /><button className="text-xs text-zinc-400 hover:text-rose-600" title="Usuń własny wpis (możliwe przez 24 h)">usuń</button></form>
                  )}
                </div>
                <p className="whitespace-pre-wrap">{n.zakres}</p>
                {plikiWpisu(n.id).length > 0 && <p className="text-xs">{plikiWpisu(n.id).map((f) => <a key={f.id} href={`/api/pliki/${f.id}`} target="_blank" rel="noreferrer" className="mr-2 text-marka underline">📎 {f.nazwa || 'plik'}</a>)}</p>}
              </li>
            );
          })}
          {!historia.length && <li className="py-1 text-sm text-zinc-500">Brak wpisów.</li>}
        </ul>
      </section>
    </div>
  );
}
