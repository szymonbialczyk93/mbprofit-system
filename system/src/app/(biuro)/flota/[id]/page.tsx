import Link from 'next/link';
import { notFound } from 'next/navigation';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { pojazdy, pojazdyTerminy, naprawy, usterki, pojazdyPliki, wizytySerwisowe } from '@/db/schema';
import { tylkoDlaAdmina, STATUS_PRYWATNY } from '@/lib/flota';
import { TYPY_TERMINOW, KATEGORIE_NAPRAW, STATUSY_POJAZDU, OTWARTE_USTERKI, nazwaTerminu, nazwaKategorii, stanTerminu, statusPojazdu, statusUsterki, zl } from '@/lib/flota';
import { fmtData, fmtDataCzas, dzisISO } from '@/lib/zgloszenia';
import { FormDane, FormTermin, FormNaprawa, FormDokument, FormPrzekazanie, FormPrzeglad, FormSprzedaz } from '../formularze';
import { wymagajBiura } from '@/lib/auth';
import { przegladyPojazdow } from '@/lib/przeglady';
import { TYPY_PRZEGLADOW, KOLOR_STANU, czynnosciZTekstu, nazwaPrzegladu } from '@/lib/przeglady-stan';
import { problemEtoll, nazwaEtoll } from '@/lib/dokumenty-kierowcow';
import { listaSerwisow, statusWizyty, OTWARTE_WIZYTY } from '@/lib/serwis';
import { usunTermin, usunNaprawe, usunDokument, dodajUsterkeBiuro, zmienStatusUsterki, usunUsterke, odbierzZSerwisu, przelaczUkrycie, cofnijSprzedaz } from '../actions';
import { UsterkaDodatki } from '@/components/usterka-dodatki';

export const metadata = { title: 'Karta pojazdu' };

export default async function KartaPojazdu(props: PageProps<'/flota/[id]'>) {
  const { id } = await props.params;
  const u = await wymagajBiura();
  const db = await getDb();
  const [p] = await db.select().from(pojazdy).where(eq(pojazdy.id, id));
  if (!p || (tylkoDlaAdmina(p) && u.rola !== 'admin')) notFound(); // ukryty / prywatny: tylko administrator
  const [terminy, listaNapraw, listaUsterek, pliki, wizyty, serwisy] = await Promise.all([
    db.select().from(pojazdyTerminy).where(eq(pojazdyTerminy.pojazdId, id)).orderBy(desc(pojazdyTerminy.dataDo)),
    db.select().from(naprawy).where(eq(naprawy.pojazdId, id)).orderBy(desc(naprawy.data)),
    db.select().from(usterki).where(eq(usterki.pojazdId, id)).orderBy(desc(usterki.utworzono)),
    db.select().from(pojazdyPliki).where(eq(pojazdyPliki.pojazdId, id)).orderBy(desc(pojazdyPliki.kiedy)),
    db.select().from(wizytySerwisowe).where(eq(wizytySerwisowe.pojazdId, id)).orderBy(desc(wizytySerwisowe.przyjeto)),
    listaSerwisow(),
  ]);
  const przeglady = (await przegladyPojazdow([id])).get(id) ?? [];
  const etoll = problemEtoll(p);
  const admin = u.rola === 'admin';
  const wizyta = wizyty.find((w) => OTWARTE_WIZYTY.includes(w.status));
  const aktualny = new Map<string, (typeof terminy)[number]>();
  for (const t of terminy) if (!aktualny.has(t.typ)) aktualny.set(t.typ, t);
  const otwarte = listaUsterek.filter((u) => OTWARTE_USTERKI.includes(u.status));
  const rok = new Date().getFullYear();
  const kosztRok = listaNapraw.filter((n) => n.data.startsWith(String(rok))).reduce((a, n) => a + Number(n.kosztNetto ?? 0), 0);
  const kosztRazem = listaNapraw.reduce((a, n) => a + Number(n.kosztNetto ?? 0), 0);
  const plikiNaprawy = (nid: number) => pliki.filter((f) => f.naprawaId === nid);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/flota" className="text-sm text-zinc-500 hover:underline">← Pojazdy</Link>
        <h2 className="text-2xl font-semibold">{p.nrRej || p.id}</h2>
        <span className="text-zinc-600">{p.marka} {p.model}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs ${statusPojazdu(p.status).kolor}`}>{statusPojazdu(p.status).nazwa}</span>
        {p.przebieg && <span className="text-sm text-zinc-500">{p.przebieg.toLocaleString('pl-PL')} km{p.przebiegData && ` (${fmtData(p.przebiegData)})`}</span>}
        {p.ukryty && <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-white" title="Widoczny tylko dla administratora">ukryty</span>}
        {p.etollTyp ? <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700" title={p.etollUwagi}>e-TOLL: {nazwaEtoll(p.etollTyp)}{p.etollNumer && ` · ${p.etollNumer}`}</span>
          : etoll && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">{etoll}</span>}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        {TYPY_TERMINOW.filter((t) => t.kod !== 'INNE').map((t) => {
          const a = aktualny.get(t.kod);
          const st = stanTerminu(a?.dataDo ?? null);
          return (
            <div key={t.kod} className={`karta p-3 ${st.kod === 'po' ? 'border-rose-300 bg-rose-50' : st.kod === 'wkrotce' ? 'border-amber-300 bg-amber-50' : ''}`}>
              <p className="text-xs text-zinc-500">{t.nazwa}</p>
              <p className="font-semibold">{a ? fmtData(a.dataDo) : <span className="font-normal text-zinc-400">—</span>}</p>
              {a && <p className={`text-xs ${st.kolor}`}>{st.tekst}</p>}
            </div>
          );
        })}
      </div>

      {p.status === 'sprzedany' && (
        <section className="karta flex flex-wrap items-center gap-3 border-zinc-300 bg-zinc-50 p-4 text-sm">
          <b>Sprzedany{p.dataSprzedazy && ` ${fmtData(p.dataSprzedazy)}`}</b>
          {p.nabywca && <span>nabywca: {p.nabywca}</span>}
          {p.cenaSprzedazy && <span>cena netto: {zl(p.cenaSprzedazy)}</span>}
          {p.sprzedazUwagi && <span className="text-zinc-600">{p.sprzedazUwagi}</span>}
          {admin && <form action={cofnijSprzedaz} className="ml-auto"><input type="hidden" name="id" value={p.id} /><button className="text-xs text-zinc-500 underline">cofnij sprzedaż</button></form>}
        </section>
      )}

      <section className={`karta p-5 ${wizyta?.status === 'gotowy' ? 'border-sky-300 bg-sky-50' : ''}`}>
        <h3 className="mb-3 text-sm font-semibold">Serwis zewnętrzny</h3>
        {wizyta ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className={`rounded-full px-2 py-0.5 text-xs ${statusWizyty(wizyta.status).kolor}`}>{statusWizyty(wizyta.status).nazwa}</span>
            <b>{wizyta.serwis}</b>
            <span className="text-zinc-500">przyjęte {fmtDataCzas(wizyta.przyjeto)} ({wizyta.przyjal}){wizyta.gotowe && ` · gotowe ${fmtDataCzas(wizyta.gotowe)}`}</span>
            {wizyta.opis && <span className="w-full">{wizyta.opis}</span>}
            <form action={odbierzZSerwisu} className="ml-auto"><input type="hidden" name="wizyta" value={wizyta.id} />
              <button className={wizyta.status === 'gotowy' ? 'przycisk' : 'przycisk-jasny'}>Potwierdź odbiór — auto wraca do pracy</button></form>
          </div>
        ) : <FormPrzekazanie pojazdId={p.id} serwisy={serwisy} />}
        {wizyty.some((w) => w.status === 'odebrany') && (
          <details className="mt-3 text-sm"><summary className="cursor-pointer text-xs text-zinc-500">Poprzednie pobyty w serwisie ({wizyty.filter((w) => w.status === 'odebrany').length})</summary>
            <ul className="mt-2 space-y-1 text-xs text-zinc-600">{wizyty.filter((w) => w.status === 'odebrany').map((w) => <li key={w.id}>{fmtDataCzas(w.przyjeto)} → {w.odebrano && fmtDataCzas(w.odebrano)} · <b>{w.serwis}</b>{w.opis && ` · ${w.opis}`}{w.odebral && ` · odebrał(a): ${w.odebral}`}</li>)}</ul>
          </details>
        )}
      </section>

      <section className="karta p-5">
        <div className="mb-3 flex items-baseline gap-3">
          <h3 className="text-sm font-semibold">Przeglądy okresowe</h3>
          <span className="text-xs text-zinc-500">wymiana należna po czasie albo po kilometrach (co pierwsze), liczone od ostatniej wymiany w historii napraw{!admin && ' · interwały ustawia administrator'}</span>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-zinc-500"><tr><th className="py-1">Rodzaj</th><th className="py-1">Interwał</th><th className="py-1">Ostatnia wymiana</th><th className="py-1">Następna</th><th className="py-1">Stan</th></tr></thead>
          <tbody>
            {TYPY_PRZEGLADOW.map((t) => {
              const x = przeglady.find((q) => q.typ === t.kod);
              return (
                <tr key={t.kod} className="border-t border-zinc-100 align-top">
                  <td className="py-1.5 pr-2 font-medium">{t.nazwa}</td>
                  <td className="py-1.5 pr-2 text-zinc-600">{x ? [x.interwalKm && `${x.interwalKm.toLocaleString('pl-PL')} km`, x.interwalMies && `${x.interwalMies} mies.`].filter(Boolean).join(' / ') : <span className="text-zinc-400">nie ustawiono</span>}</td>
                  <td className="py-1.5 pr-2 text-zinc-600">{x?.ostatnia ? <>{fmtData(x.ostatnia.data)}{x.ostatnia.km !== null && ` · ${x.ostatnia.km.toLocaleString('pl-PL')} km`}{x.ostatnia.zrodlo === 'start' && <span className="text-xs text-zinc-400"> (start)</span>}</> : x ? '—' : ''}</td>
                  <td className="py-1.5 pr-2 text-zinc-600">{x?.stan && [x.stan.nastepnaData && fmtData(x.stan.nastepnaData), x.stan.nastepneKm !== null && `${x.stan.nastepneKm.toLocaleString('pl-PL')} km`].filter(Boolean).join(' / ')}</td>
                  <td className={`py-1.5 ${x?.stan ? KOLOR_STANU[x.stan.kod] : ''}`}>{x?.stan?.tekst}
                    {admin && <details className="mt-1 font-normal text-zinc-700"><summary className="cursor-pointer text-xs text-marka">{x ? 'zmień' : 'ustaw interwał'}</summary><div className="mt-2"><FormPrzeglad pojazdId={p.id} typ={t.kod} p={x} /></div></details>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!p.przebieg && przeglady.some((x) => x.interwalKm) && <p className="mt-2 text-xs text-amber-700">Brak aktualnego przebiegu auta — warunek kilometrów nie jest sprawdzany. Uzupełnij przebieg w danych pojazdu albo we wpisie naprawy.</p>}
      </section>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <section className="karta p-5">
            <h3 className="mb-3 text-sm font-semibold">Usterki {otwarte.length > 0 && <span className="text-rose-700">({otwarte.length} otwarte)</span>}</h3>
            <ul className="divide-y divide-zinc-100">
              {listaUsterek.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                  <span className={`rounded-full px-2 py-0.5 text-xs ${statusUsterki(u.status).kolor}`}>{statusUsterki(u.status).nazwa}</span>
                  {u.pilne && <span className="rounded bg-rose-600 px-1.5 text-xs font-semibold text-white">PILNE</span>}
                  <span className="flex-1">{u.opis}<span className="block text-xs text-zinc-500">{u.zglosil}, {fmtDataCzas(u.utworzono)}{u.uwagi && ` · ${u.uwagi}`}</span>
                    <UsterkaDodatki zdjecia={pliki.filter((f) => f.usterkaId === u.id)} lat={u.lat} lng={u.lng} dokladnosc={u.dokladnosc} />
                  </span>
                  {OTWARTE_USTERKI.includes(u.status) && (
                    <form action={zmienStatusUsterki} className="flex gap-1">
                      <input type="hidden" name="id" value={u.id} />
                      {u.status === 'nowa' && <button name="status" value="w_naprawie" className="przycisk-jasny px-2 py-1 text-xs">w naprawie</button>}
                      <button name="status" value="usunieta" className="przycisk-jasny px-2 py-1 text-xs">usunięta</button>
                      <button name="status" value="odrzucona" className="px-2 py-1 text-xs text-zinc-500 underline">odrzuć</button>
                    </form>
                  )}
                  <form action={usunUsterke}><input type="hidden" name="id" value={u.id} /><button className="text-xs text-zinc-400 hover:text-rose-600" aria-label="Usuń usterkę" title="usuń wpis (administrator)">✕</button></form>
                </li>
              ))}
              {!listaUsterek.length && <li className="py-2 text-sm text-zinc-500">Brak zgłoszonych usterek.</li>}
            </ul>
            <form action={dodajUsterkeBiuro} className="mt-3 flex flex-wrap items-center gap-2">
              <input type="hidden" name="pojazd" value={p.id} />
              <input name="opis" className="pole flex-1" placeholder="Nowa usterka, np. wyciek z hydrauliki zasypu" aria-label="Opis usterki" />
              <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="pilne" value="tak" /> pilne</label>
              <button className="przycisk-jasny">Dodaj</button>
            </form>
          </section>

          <section className="karta p-5">
            <div className="mb-3 flex items-baseline gap-3">
              <h3 className="text-sm font-semibold">Historia napraw</h3>
              <span className="text-xs text-zinc-500">{rok}: {zl(kosztRok) || '0 zł'} · łącznie: {zl(kosztRazem) || '0 zł'} netto</span>
            </div>
            <details className="mb-4 rounded-md border border-zinc-200 p-3">
              <summary className="cursor-pointer text-sm font-medium text-marka">+ Dodaj naprawę / serwis</summary>
              <div className="mt-3"><FormNaprawa pojazdId={p.id} kategorie={KATEGORIE_NAPRAW} usterki={otwarte.map((u) => ({ id: u.id, opis: u.opis }))} dzis={dzisISO()} /></div>
            </details>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-zinc-500"><tr><th className="py-1">Data</th><th className="py-1">Kategoria / zakres</th><th className="py-1">Warsztat</th><th className="py-1 text-right">Przebieg</th><th className="py-1 text-right">Netto</th><th /></tr></thead>
              <tbody>
                {listaNapraw.map((n) => (
                  <tr key={n.id} className="border-t border-zinc-100 align-top">
                    <td className="whitespace-nowrap py-1.5 pr-2">{fmtData(n.data)}</td>
                    <td className="py-1.5 pr-2"><span className="text-xs text-zinc-500">{nazwaKategorii(n.kategoria)}</span>{czynnosciZTekstu(n.czynnosci).map((c) => <span key={c} className="ml-1 rounded bg-emerald-50 px-1 text-xs text-emerald-800">✓ {nazwaPrzegladu(c)}</span>)}<div className="whitespace-pre-wrap">{n.zakres}</div>
                      {(n.nrFaktury || plikiNaprawy(n.id).length > 0) && <div className="text-xs text-zinc-500">FV {n.nrFaktury} {plikiNaprawy(n.id).map((f) => <a key={f.id} href={`/api/pliki/${f.id}`} target="_blank" rel="noreferrer" className="ml-1 text-marka underline">📎 {f.nazwa || 'plik'}</a>)}</div>}
                    </td>
                    <td className="py-1.5 pr-2 text-zinc-600">{n.warsztat}{n.serwisId && <span className="block text-xs text-sky-700" title="Wpis dodany przez serwis w jego panelu">wpis serwisu</span>}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums text-zinc-600">{n.przebieg?.toLocaleString('pl-PL')}</td>
                    <td className="py-1.5 text-right tabular-nums">{zl(n.kosztNetto)}</td>
                    <td className="py-1.5 pl-2"><form action={usunNaprawe}><input type="hidden" name="id" value={n.id} /><button className="text-xs text-zinc-400 hover:text-rose-600" aria-label="Usuń naprawę" title="usuń (administrator)">✕</button></form></td>
                  </tr>
                ))}
                {!listaNapraw.length && <tr><td colSpan={6} className="py-3 text-zinc-500">Brak wpisów. Historię z zewnętrznych serwisów można dopisywać na podstawie faktur.</td></tr>}
              </tbody>
            </table>
          </section>

          <section className="karta p-5">
            <h3 className="mb-3 text-sm font-semibold">Dane pojazdu</h3>
            <FormDane p={p} statusy={STATUSY_POJAZDU.filter((s) => admin || s.kod !== STATUS_PRYWATNY)} />
          </section>
        </div>

        <aside className="space-y-5">
          <section className="karta p-5">
            <h3 className="mb-3 text-sm font-semibold">Terminy (historia)</h3>
            <FormTermin pojazdId={p.id} typy={TYPY_TERMINOW} dzis={dzisISO()} />
            <ul className="mt-4 divide-y divide-zinc-100 text-sm">
              {terminy.map((t) => (
                <li key={t.id} className="flex items-start gap-2 py-1.5">
                  <span className="w-28 shrink-0 text-xs text-zinc-500">{nazwaTerminu(t.typ)}</span>
                  <span className="flex-1">do <b>{fmtData(t.dataDo)}</b>{t.firma && ` · ${t.firma}`}{t.numer && ` · ${t.numer}`}{t.koszt && ` · ${zl(t.koszt)}`}{t.uwagi && <span className="block text-xs text-zinc-500">{t.uwagi}</span>}</span>
                  <form action={usunTermin}><input type="hidden" name="id" value={t.id} /><button className="text-xs text-zinc-400 hover:text-rose-600" aria-label="Usuń termin">✕</button></form>
                </li>
              ))}
              {!terminy.length && <li className="py-2 text-zinc-500">Brak terminów.</li>}
            </ul>
          </section>
          {admin && (
            <section className="karta space-y-3 p-5">
              <h3 className="text-sm font-semibold">Administracja pojazdem</h3>
              <form action={przelaczUkrycie} className="space-y-1">
                <input type="hidden" name="id" value={p.id} />
                <button className="przycisk-jasny w-full" disabled={!p.ukryty && !!wizyta}>{p.ukryty ? 'Pokaż pojazd wszystkim' : 'Ukryj pojazd (widoczny tylko dla administratora)'}</button>
                <p className="text-xs text-zinc-500">{p.ukryty ? 'Ukryty: dyspozytorzy, rozpiska, serwisy, kierowcy i przypomnienia e-mail go nie widzą.' : wizyta ? 'Auto jest w serwisie — ukrycie możliwe po odbiorze.' : 'Ukryty pojazd nie pojawia się dyspozytorom, w rozpisce, w panelu serwisów, u kierowców ani w przypomnieniach e-mail.'}</p>
              </form>
              {p.status !== 'sprzedany' && (
                <details className="rounded-md border border-zinc-200 p-3">
                  <summary className="cursor-pointer text-sm font-medium text-rose-700">Sprzedaż pojazdu</summary>
                  <div className="mt-3"><FormSprzedaz pojazdId={p.id} dzis={dzisISO()} /></div>
                </details>
              )}
            </section>
          )}
          <section className="karta p-5">
            <h3 className="mb-3 text-sm font-semibold">Dokumenty</h3>
            <FormDokument pojazdId={p.id} />
            <ul className="mt-3 space-y-1 text-sm">
              {pliki.filter((f) => !f.naprawaId && !f.usterkaId).map((f) => (
                <li key={f.id} className="flex items-center gap-2">
                  <a href={`/api/pliki/${f.id}`} target="_blank" rel="noreferrer" className="flex-1 text-marka underline">📎 {f.nazwa || f.rodzaj}</a>
                  <span className="text-xs text-zinc-500">{f.rodzaj}</span>
                  <form action={usunDokument}><input type="hidden" name="id" value={f.id} /><button className="text-xs text-zinc-400 hover:text-rose-600" aria-label="Usuń dokument">✕</button></form>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
