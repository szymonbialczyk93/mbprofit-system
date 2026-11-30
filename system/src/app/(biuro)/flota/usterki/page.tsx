import Link from 'next/link';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { wymagajBiura } from '@/lib/auth';
import { getDb } from '@/db';
import { usterki, pojazdy, pojazdyPliki } from '@/db/schema';
import { UsterkaDodatki } from '@/components/usterka-dodatki';
import { OTWARTE_USTERKI, statusUsterki, statusPojazdu, widocznePojazdy } from '@/lib/flota';
import { fmtDataCzas } from '@/lib/zgloszenia';
import { zmienStatusUsterki } from '../actions';

export const metadata = { title: 'Flota — usterki' };

export default async function Usterki(props: PageProps<'/flota/usterki'>) {
  const sp = await props.searchParams;
  const wszystkie = sp.wszystkie === '1';
  const admin = (await wymagajBiura()).rola === 'admin';
  const db = await getDb();
  const lista = await db.select({ u: usterki, nrRej: pojazdy.nrRej, marka: pojazdy.marka, model: pojazdy.model, status: pojazdy.status })
    .from(usterki).innerJoin(pojazdy, eq(pojazdy.id, usterki.pojazdId))
    .where(and(wszystkie ? undefined : inArray(usterki.status, OTWARTE_USTERKI), widocznePojazdy(admin))).orderBy(desc(usterki.pilne), desc(usterki.utworzono)).limit(200);
  const ids = lista.map((x) => x.u.id);
  const zdjecia = ids.length ? await db.select({ id: pojazdyPliki.id, usterkaId: pojazdyPliki.usterkaId }).from(pojazdyPliki).where(inArray(pojazdyPliki.usterkaId, ids)) : [];
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 text-sm">
        <p className="text-zinc-600">Usterki zgłaszane przez kierowców z telefonu i przez biuro.</p>
        <Link href={wszystkie ? '/flota/usterki' : '/flota/usterki?wszystkie=1'} className="ml-auto text-marka underline">{wszystkie ? 'tylko otwarte' : 'pokaż także zamknięte'}</Link>
      </div>
      <div className="space-y-2">
        {lista.map(({ u, nrRej, marka, model, status }) => (
          <div key={u.id} className={`karta flex flex-wrap items-center gap-3 p-4 ${u.pilne && OTWARTE_USTERKI.includes(u.status) ? 'border-rose-300' : ''}`}>
            <div className="min-w-60 flex-1">
              <p className="text-sm"><Link href={`/flota/${u.pojazdId}`} className="font-semibold text-marka hover:underline">{nrRej}</Link> <span className="text-zinc-500">{marka} {model}</span>
                {status !== 'aktywny' && <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${statusPojazdu(status).kolor}`}>{statusPojazdu(status).nazwa}</span>}</p>
              <p className="mt-1">{u.pilne && <span className="mr-2 rounded bg-rose-600 px-1.5 text-xs font-semibold text-white">PILNE</span>}{u.opis}</p>
              <p className="text-xs text-zinc-500">{u.zglosil}, {fmtDataCzas(u.utworzono)}</p>
              <UsterkaDodatki zdjecia={zdjecia.filter((z) => z.usterkaId === u.id)} lat={u.lat} lng={u.lng} dokladnosc={u.dokladnosc} />
            </div>
            <span className={`rounded-full px-2 py-0.5 text-xs ${statusUsterki(u.status).kolor}`}>{statusUsterki(u.status).nazwa}</span>
            {OTWARTE_USTERKI.includes(u.status) && (
              <form action={zmienStatusUsterki} className="flex gap-1">
                <input type="hidden" name="id" value={u.id} />
                {u.status === 'nowa' && <button name="status" value="w_naprawie" className="przycisk-jasny px-2 py-1 text-xs">w naprawie</button>}
                <button name="status" value="usunieta" className="przycisk-jasny px-2 py-1 text-xs">usunięta</button>
                <button name="status" value="odrzucona" className="px-2 py-1 text-xs text-zinc-500 underline">odrzuć</button>
              </form>
            )}
          </div>
        ))}
        {!lista.length && <p className="karta p-6 text-center text-sm text-zinc-500">Brak otwartych usterek.</p>}
      </div>
    </div>
  );
}
