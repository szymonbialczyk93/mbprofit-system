'use client';
import { useActionState, useEffect, useState } from 'react';
import { zglosUsterke, type WynikUsterki } from './actions';

type Gps = { stan: 'pobieranie' | 'ok' | 'brak'; lat?: number; lng?: number; dokladnosc?: number; powod?: string };

/** Pobiera lokalizację telefonu (za zgodą kierowcy). Działa tylko na HTTPS lub localhost. */
function useLokalizacja(): Gps {
  const [gps, setGps] = useState<Gps>({ stan: 'pobieranie' }); // ten sam stan na serwerze i w przeglądarce
  useEffect(() => {
    if (!navigator.geolocation || !window.isSecureContext) {
      Promise.resolve().then(() => setGps({ stan: 'brak', powod: !window.isSecureContext ? 'lokalizacja działa tylko przez HTTPS' : 'telefon nie udostępnia lokalizacji' }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => setGps({ stan: 'ok', lat: p.coords.latitude, lng: p.coords.longitude, dokladnosc: p.coords.accuracy }),
      (e) => setGps({ stan: 'brak', powod: e.code === e.PERMISSION_DENIED ? 'brak zgody na lokalizację' : 'nie udało się ustalić położenia' }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }, []);
  return gps;
}

export function FormUsterki({ tablica }: { tablica: string }) {
  const [w, akcja, trwa] = useActionState<WynikUsterki, FormData>(zglosUsterke, {});
  const gps = useLokalizacja();
  return (
    <form action={akcja} key={w.ok ?? 'f'} className="karta space-y-4 p-4">
      <div>
        <label className="etykieta text-sm" htmlFor="tablica">Numer rejestracyjny auta</label>
        <input id="tablica" name="tablica" defaultValue={w.tablica ?? tablica} required autoComplete="off" autoCapitalize="characters" spellCheck={false}
          className="pole py-3 text-center font-mono text-xl uppercase tracking-wider" placeholder="KR 7LF07" />
        <p className="mt-1 text-xs text-zinc-500">Można ze spacją lub bez, np. KR 7LF07 albo KR7LF07.</p>
      </div>
      <div>
        <label className="etykieta text-sm" htmlFor="opis">Co się dzieje?</label>
        <textarea id="opis" name="opis" rows={4} className="pole text-base" defaultValue={w.opis} required placeholder="np. wyciek oleju z hydrauliki, nie działa lewy kierunkowskaz" />
      </div>
      <label className="flex items-center gap-2 rounded-md bg-rose-50 p-3 text-base text-rose-900"><input type="checkbox" name="pilne" value="tak" className="h-5 w-5" /> Pilne — auto nie powinno jeździć</label>
      <div>
        <label className="etykieta text-sm" htmlFor="zdjecie">Zdjęcie (opcjonalnie)</label>
        <input id="zdjecie" name="zdjecie" type="file" accept="image/*" capture="environment" className="pole py-2" />
      </div>

      {gps.stan === 'ok' && <>
        <input type="hidden" name="lat" value={gps.lat} /><input type="hidden" name="lng" value={gps.lng} /><input type="hidden" name="dokladnosc" value={gps.dokladnosc} />
      </>}
      <p className={`text-xs ${gps.stan === 'ok' ? 'text-emerald-700' : 'text-zinc-500'}`} role="status">
        📍 {gps.stan === 'pobieranie' ? 'Ustalanie lokalizacji…' : gps.stan === 'ok' ? `Lokalizacja zostanie dołączona (dokładność ok. ${Math.round(gps.dokladnosc ?? 0)} m)` : `Bez lokalizacji: ${gps.powod}`}
      </p>

      {w.blad && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{w.blad}</p>}
      {w.ok && <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{w.ok}</p>}
      <button className="przycisk w-full py-3 text-base" disabled={trwa}>{trwa ? 'Wysyłanie…' : 'Zgłoś usterkę'}</button>
    </form>
  );
}
