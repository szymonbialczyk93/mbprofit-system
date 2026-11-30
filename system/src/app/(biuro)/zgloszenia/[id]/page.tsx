import Link from 'next/link';
import { notFound } from 'next/navigation';
import { eq, asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { zgloszenia, zdarzenia, zdjecia, pracownicy } from '@/db/schema';
import { pobierzSlowniki, pobierzKierowcow, pobierzBrygadyMpo, nazwaZ } from '@/lib/slowniki';
import { fmtData, fmtDataCzas, dzisISO } from '@/lib/zgloszenia';
import { nrZgloszenia, STATUSY } from '@/lib/kategorie';
import { StatusZnacznik } from '@/components/status';
import { OdbiorcaPola } from '@/components/odbiorca';
import { kierowcyZPowiadomieniami } from '@/lib/push';
import { przypisz, zmienStatus, zapiszOdpowiedz, dodajKomentarz } from '../actions';

export const metadata = { title: 'Zgłoszenie' };

function Pole({ l, v }: { l: string; v?: string | null }) {
  return <div><dt className="text-xs text-zinc-500">{l}</dt><dd className="text-sm">{v || <span className="text-zinc-400">—</span>}</dd></div>;
}

export default async function Zgloszenie(props: PageProps<'/zgloszenia/[id]'>) {
  const { id } = await props.params;
  const db = await getDb();
  const [z] = await db.select().from(zgloszenia).where(eq(zgloszenia.id, Number(id) || 0));
  if (!z) notFound();
  const [slowniki, kierowcy, brygady, historia, fotki, kierowca, zPush] = await Promise.all([
    pobierzSlowniki(), pobierzKierowcow(), pobierzBrygadyMpo(),
    db.select().from(zdarzenia).where(eq(zdarzenia.zgloszenieId, z.id)).orderBy(asc(zdarzenia.kiedy)),
    db.select().from(zdjecia).where(eq(zdjecia.zgloszenieId, z.id)).orderBy(asc(zdjecia.kiedy)),
    z.kierowcaId ? db.select().from(pracownicy).where(eq(pracownicy.id, z.kierowcaId)).then((r) => r[0]) : null,
    kierowcyZPowiadomieniami(),
  ]);
  const adres = `${z.ulica} ${z.numer}`.trim();
  const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${adres}, ${z.miejscowosc || 'Kraków'}`)}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/zgloszenia" className="text-sm text-zinc-500 hover:underline">← Zgłoszenia</Link>
        <h1 className="text-xl font-semibold">Zgłoszenie {nrZgloszenia(z)}</h1>
        <StatusZnacznik status={z.status} />
        {z.zImportu && <span className="text-xs text-zinc-400">z importu dziennika Excel</span>}
        <Link href={`/zgloszenia/${z.id}/edycja`} className="przycisk-jasny ml-auto">Edytuj</Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <section className="karta p-5">
            <div className="mb-4 flex flex-wrap items-baseline gap-x-3">
              <h2 className="text-lg font-semibold">{adres}</h2>
              <span className="text-zinc-500">{z.miejscowosc}</span>
              <a href={mapa} target="_blank" rel="noreferrer" className="text-sm text-marka underline">mapa</a>
            </div>
            <p className="whitespace-pre-wrap">{z.opis}</p>
            {z.uwagi && <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900"><b>Uwagi:</b> {z.uwagi}</p>}
            <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Pole l="Przyjęte" v={fmtDataCzas(z.dataPrzyjecia)} />
              <Pole l="Dyspozytor" v={nazwaZ(slowniki.dyspozytor, z.dyspozytor)} />
              <Pole l="Zgłaszający / źródło" v={`${z.zglaszajacy} · ${nazwaZ(slowniki.zrodlo, z.zrodlo)}`} />
              <Pole l="Termin" v={fmtData(z.termin)} />
              <Pole l="Rodzaj" v={nazwaZ(slowniki.rodzaj, z.rodzaj)} />
              <Pole l="Kategoria" v={nazwaZ(slowniki.kategoria, z.kategoria)} />
              <Pole l="Sektor" v={z.sektor} />
              <Pole l="Typ deklaracji" v={nazwaZ(slowniki.typ_deklaracji, z.typDeklaracji)} />
              <Pole l="Data realizacji" v={fmtData(z.dataRealizacji)} />
              {z.powod && <Pole l="Powód niezrealizowania" v={nazwaZ(slowniki.powod, z.powod)} />}
            </dl>
          </section>

          {fotki.length > 0 && (
            <section className="karta p-5">
              <h2 className="mb-3 text-sm font-semibold">Zdjęcia ({fotki.length})</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {fotki.map((f) => (
                  <a key={f.id} href={`/api/zdjecia/${f.id}`} target="_blank" rel="noreferrer" className="block">
                    <img src={`/api/zdjecia/${f.id}`} alt={`Zdjęcie od ${f.kto}`} className="aspect-square w-full rounded-md object-cover" loading="lazy" />
                    <span className="text-xs text-zinc-500">{f.kto}, {fmtDataCzas(f.kiedy)}</span>
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="karta p-5">
            <h2 className="mb-3 text-sm font-semibold">Historia</h2>
            <ol className="space-y-3 border-l border-zinc-200 pl-4">
              {historia.map((h) => (
                <li key={h.id} className="text-sm">
                  <span className="text-zinc-500">{fmtDataCzas(h.kiedy)} · {h.kto}</span>
                  <div>{({ utworzono: 'Utworzono zgłoszenie', status: 'Status: ', przypisano: 'Przekazano: ', komentarz: '', zdjecie: 'Dodano zdjęcie', edycja: 'Edycja: ' } as Record<string, string>)[h.typ] ?? ''}{h.opis}</div>
                </li>
              ))}
              {!historia.length && <li className="text-sm text-zinc-500">Brak wpisów{z.zImportu ? ' — zgłoszenie z importu dziennika.' : '.'}</li>}
            </ol>
            <form action={dodajKomentarz} className="mt-4 flex gap-2">
              <input type="hidden" name="id" value={z.id} />
              <input name="komentarz" className="pole" placeholder="Dodaj notatkę (np. rozmowa ze zgłaszającym)" />
              <button className="przycisk-jasny">Dodaj</button>
            </form>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="karta space-y-3 p-5">
            <h2 className="text-sm font-semibold">Odbiorca</h2>
            <p className="text-sm">
              {z.odbiorcaTyp === 'mpo' ? <>Brygada MPO <b>{z.odbiorcaKod}</b></>
                : kierowca ? <>Kierowca <b>{kierowca.nazwisko} {kierowca.imie}</b>{!kierowca.pinHash ? <span className="block text-xs text-amber-700">Ten kierowca nie ma PIN-u — nie zobaczy zgłoszenia w telefonie.</span>
                  : <span className="block text-xs text-zinc-500">{zPush.has(kierowca.id) ? '🔔 dostaje powiadomienie push na telefon' : 'bez powiadomień push — zobaczy zgłoszenie na liście w aplikacji'}</span>}</>
                : z.odbiorcaTyp === 'inny' ? <b>{z.odbiorcaKod}</b> : <span className="text-zinc-500">nieprzypisane</span>}
            </p>
            <form action={przypisz} className="space-y-3 border-t border-zinc-100 pt-3">
              <input type="hidden" name="id" value={z.id} />
              <OdbiorcaPola kierowcy={kierowcy} brygady={brygady} domyslnie={{ typ: z.odbiorcaTyp, kierowcaId: z.kierowcaId, kod: z.odbiorcaKod }} />
              <button className="przycisk-jasny w-full">Zmień odbiorcę</button>
            </form>
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-sm font-semibold">Zmień status</h2>
            <form action={zmienStatus} className="space-y-3">
              <input type="hidden" name="id" value={z.id} />
              <select name="status" className="pole" defaultValue={z.status} aria-label="Status">
                {STATUSY.map((s) => <option key={s.kod} value={s.kod}>{s.nazwa}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="etykieta" htmlFor="data_realizacji">Data realizacji</label><input id="data_realizacji" name="data_realizacji" type="date" className="pole" defaultValue={z.dataRealizacji ?? dzisISO()} /></div>
                <div><label className="etykieta" htmlFor="powod">Powód (gdy nie)</label>
                  <select id="powod" name="powod" className="pole" defaultValue={z.powod}><option value="">—</option>{slowniki.powod.map((p) => <option key={p.kod} value={p.kod}>{p.nazwa}</option>)}</select>
                </div>
              </div>
              <input name="komentarz" className="pole" placeholder="Komentarz (opcjonalnie)" />
              <button className="przycisk w-full">Zapisz status</button>
            </form>
          </section>

          <section className="karta p-5">
            <h2 className="mb-3 text-sm font-semibold">Odpowiedź zwrotna do zgłaszającego</h2>
            <form action={zapiszOdpowiedz} className="space-y-3">
              <input type="hidden" name="id" value={z.id} />
              <textarea name="odpowiedz" rows={3} className="pole" defaultValue={z.odpowiedz} placeholder="np. Odebrane 02.12, brak wystawienia zgodnie z harmonogramem" />
              <div className="flex gap-2">
                <button className="przycisk-jasny flex-1">Zapisz</button>
                <button name="zamknij" value="tak" className="przycisk flex-1">Zapisz i zamknij</button>
              </div>
            </form>
          </section>
        </aside>
      </div>
    </div>
  );
}
