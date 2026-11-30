'use client';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { waliduj, osobyWiersza, type Wiersz, type OsobaInfo, type PojazdInfo, type NieobInfo } from '@/lib/rozpiska-walidacja';
import { zapiszRozpiske, opublikuj, cofnijPublikacje, type WynikZapisu } from './actions';
import { WyborOsoby, WyborAuta, type GdzieOsoba } from './wybor-osoby';

type Props = {
  data: string; dzienTyg: string; status: string; wiersze: Wiersz[];
  osoby: OsobaInfo[]; pojazdy: PojazdInfo[]; nieob: NieobInfo; sekcje: { kod: string; nazwa: string; bezAuta: boolean; aktywna: boolean }[]; sekcjeBezAuta?: string[];
};

let licznik = 0;
const nowyKlucz = () => `n${Date.now()}-${licznik++}`;

export function EdytorRozpiski({ data, dzienTyg, status, wiersze: start, osoby, pojazdy, nieob, sekcje: wszystkieSekcje }: Props) {
  const [wiersze, setWiersze] = useState<Wiersz[]>(start);
  const [zmiany, setZmiany] = useState(false);
  const [komunikat, setKomunikat] = useState<{ typ: 'ok' | 'blad'; tekst: string; lista?: string[] } | null>(null);
  const [trwa, start2] = useTransition();
  const router = useRouter();

  // nieaktywne sekcje pokazujemy tylko, gdy ta rozpiska ma w nich wiersze; nieznane kody (np. po usunięciu) — na końcu
  const sekcje = [...wszystkieSekcje.filter((s) => s.aktywna || wiersze.some((w) => w.sekcja === s.kod)),
    ...[...new Set(wiersze.map((w) => w.sekcja))].filter((k) => !wszystkieSekcje.some((s) => s.kod === k)).map((k) => ({ kod: k, nazwa: k, bezAuta: false, aktywna: false }))];
  const bezAuta = useMemo(() => wszystkieSekcje.filter((s) => s.bezAuta).map((s) => s.kod), [wszystkieSekcje]);
  const mapaOsob = useMemo(() => new Map(osoby.map((o) => [o.id, o])), [osoby]);
  const mapaAut = useMemo(() => new Map(pojazdy.map((p) => [p.id, p])), [pojazdy]);
  const { problemy, przypisani } = useMemo(() => waliduj(data, wiersze, mapaOsob, mapaAut, nieob, bezAuta), [data, wiersze, mapaOsob, mapaAut, nieob, bezAuta]);
  const problemyWiersza = useMemo(() => {
    const m = new Map<string, typeof problemy>();
    for (const p of problemy) if (p.klucz) m.set(p.klucz, [...(m.get(p.klucz) ?? []), p]);
    return m;
  }, [problemy]);
  const bledy = [...new Set(problemy.filter((p) => p.poziom === 'blad').map((p) => p.tekst))];
  const ostrzezenia = [...new Set(problemy.filter((p) => p.poziom === 'ostrzezenie').map((p) => p.tekst))];
  const nieobecni = osoby.filter((o) => nieob[o.id]);
  const nieprzypisani = osoby.filter((o) => !przypisani.has(o.id) && !nieob[o.id]);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (zmiany) e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [zmiany]);

  const zmien = (klucz: string, f: (w: Wiersz) => Wiersz) => { setWiersze((ws) => ws.map((w) => (w.klucz === klucz ? f(w) : w))); setZmiany(true); setKomunikat(null); };
  const dodaj = (sekcja: string) => { setWiersze((ws) => [...ws, { klucz: nowyKlucz(), sekcja, nazwa: '', pojazdId: null, kierowcaId: null, pomocnicy: [null, null, null], uwagi: '' }]); setZmiany(true); };
  const usun = (klucz: string) => { setWiersze((ws) => ws.filter((w) => w.klucz !== klucz)); setZmiany(true); };
  const przesun = (klucz: string, o: number) => {
    setWiersze((ws) => {
      const i = ws.findIndex((w) => w.klucz === klucz);
      const sek = ws[i].sekcja;
      let j = i + o;
      while (j >= 0 && j < ws.length && ws[j].sekcja !== sek) j += o;
      if (j < 0 || j >= ws.length) return ws;
      const kopia = [...ws]; [kopia[i], kopia[j]] = [kopia[j], kopia[i]]; return kopia;
    });
    setZmiany(true);
  };
  const usunNieobecnych = () => {
    setWiersze((ws) => ws.map((w) => {
      const zostaw = (id: string | null) => (id && nieob[id] && (nieob[id].status === 'zatwierdzony' || ['L4', 'X'].includes(nieob[id].typ)) ? null : id);
      return { ...w, kierowcaId: zostaw(w.kierowcaId), pomocnicy: w.pomocnicy.map(zostaw) };
    }));
    setZmiany(true);
  };

  const pokazBladZapisu = (r: WynikZapisu) => setKomunikat({
    typ: 'blad', tekst: r.problemy ? 'Popraw błędy przed zapisaniem opublikowanej rozpiski. Kierowcy nadal widzą ostatnią poprawną wersję:' : r.blad ?? 'Błąd zapisu', lista: r.problemy,
  });
  const zapisz = () => start2(async () => {
    const r = await zapiszRozpiske(data, JSON.stringify(wiersze));
    if (r.ok) { setZmiany(false); setKomunikat({ typ: 'ok', tekst: `Zapisano ${r.zapisano}` }); router.refresh(); }
    else pokazBladZapisu(r);
  });
  const publikuj = () => start2(async () => {
    if (zmiany) { const z = await zapiszRozpiske(data, JSON.stringify(wiersze)); if (!z.ok) { pokazBladZapisu(z); return; } setZmiany(false); }
    const r = await opublikuj(data);
    if (r.ok) { setKomunikat({ typ: 'ok', tekst: 'Opublikowano — kierowcy widzą przydział w telefonach.' }); router.refresh(); }
    else if (r.problemy) setKomunikat({ typ: 'blad', tekst: 'Rozpiska ma błędy. Popraw je przed publikacją:', lista: r.problemy });
    else setKomunikat({ typ: 'blad', tekst: r.blad ?? 'Błąd' });
  });

  const nazwaOsoby = (id: string | null) => (id ? (mapaOsob.get(id)?.etykieta.split(' — ')[0] ?? id) : '');
  const kopiujTekst = async () => {
    const linie = [`ROZPISKA ${data.split('-').reverse().join('.')} (${dzienTyg})`, ''];
    for (const s of sekcje) {
      const ws = wiersze.filter((w) => w.sekcja === s.kod && (w.pojazdId || osobyWiersza(w).length));
      if (!ws.length) continue;
      linie.push(`▶ ${s.nazwa.toUpperCase()}`);
      for (const w of ws) linie.push([w.nazwa, w.pojazdId ? mapaAut.get(w.pojazdId)?.nrRej : '', osobyWiersza(w).map(nazwaOsoby).join(' + '), w.uwagi && `(${w.uwagi})`].filter(Boolean).join(' · '));
      linie.push('');
    }
    if (nieobecni.length) linie.push(`Nieobecni: ${nieobecni.map((o) => `${nazwaOsoby(o.id)} (${nieob[o.id].typ})`).join(', ')}`);
    await navigator.clipboard.writeText(linie.join('\n'));
    setKomunikat({ typ: 'ok', tekst: 'Skopiowano rozpiskę jako tekst — wklej np. na komunikator.' });
  };

  // gdzie kto jest wpisany (do oznaczenia 🟠 w wyborze osoby)
  const gdzie = useMemo(() => {
    const m: GdzieOsoba = new Map();
    for (const w of wiersze) for (const id of osobyWiersza(w)) m.set(id, [...(m.get(id) ?? []), { klucz: w.klucz, opis: [w.sekcja, w.nazwa].filter(Boolean).join(' ') || w.sekcja }]);
    return m;
  }, [wiersze]);
  const gdzieAuto = useMemo(() => {
    const m: GdzieOsoba = new Map();
    for (const w of wiersze) if (w.pojazdId) m.set(w.pojazdId, [...(m.get(w.pojazdId) ?? []), { klucz: w.klucz, opis: [w.sekcja, w.nazwa].filter(Boolean).join(' ') || w.sekcja }]);
    return m;
  }, [wiersze]);
  const wspolne = { osoby, nieob, gdzie };

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-[#f6f7f6]/95 px-4 py-2 backdrop-blur print:hidden">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${status === 'opublikowana' ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-200 text-zinc-700'}`}>{status === 'opublikowana' ? 'Opublikowana' : 'Robocza'}</span>
        <span className={`text-sm ${bledy.length ? 'font-medium text-rose-700' : 'text-zinc-500'}`}>{bledy.length} błędów</span>
        <span className={`text-sm ${ostrzezenia.length ? 'text-amber-700' : 'text-zinc-500'}`}>{ostrzezenia.length} ostrzeżeń</span>
        {zmiany && <span className="text-sm text-amber-700">· niezapisane zmiany</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          <button onClick={zapisz} disabled={trwa || !zmiany} className="przycisk-jasny">Zapisz</button>
          <button onClick={publikuj} disabled={trwa || bledy.length > 0} title={bledy.length ? 'Popraw błędy przed publikacją' : undefined} className="przycisk">{status === 'opublikowana' ? 'Opublikuj zmiany' : 'Opublikuj'}</button>
          {status === 'opublikowana' && <button onClick={() => start2(async () => { await cofnijPublikacje(data); router.refresh(); })} disabled={trwa} className="przycisk-jasny">Cofnij publikację</button>}
          <button onClick={kopiujTekst} className="przycisk-jasny" title="Tekst do wklejenia na komunikator">Kopiuj tekst</button>
          <a href={`/rozpiska/druk?data=${data}`} target="_blank" className="przycisk-jasny">Drukuj</a>
        </div>
      </div>

      {komunikat && (
        <div role={komunikat.typ === 'blad' ? 'alert' : 'status'} className={`rounded-md px-3 py-2 text-sm ${komunikat.typ === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
          {komunikat.tekst}
          {komunikat.lista && <ul className="mt-1 list-disc pl-5">{komunikat.lista.map((l) => <li key={l}>{l}</li>)}</ul>}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[1fr_18rem]">
        <div className="space-y-4">
          {sekcje.map((s) => {
            const ws = wiersze.filter((w) => w.sekcja === s.kod);
            const ludzi = ws.reduce((a, w) => a + osobyWiersza(w).length, 0);
            return (
              <section key={s.kod} className="karta">
                <header className="flex items-center gap-2 border-b border-zinc-100 px-3 py-2">
                  <h2 className="text-sm font-semibold">{s.nazwa}</h2>
                  <span className="text-xs text-zinc-500">{ws.length} poz. · {ludzi} os.</span>
                  <button onClick={() => dodaj(s.kod)} className="ml-auto text-xs text-marka underline">+ dodaj wiersz</button>
                </header>
                {ws.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="text-left text-zinc-500"><tr>
                        <th className="w-20 px-2 py-1 font-medium">Rejon / trasa</th><th className="px-1 py-1 font-medium">Auto</th><th className="px-1 py-1 font-medium">Kierowca</th>
                        <th className="px-1 py-1 font-medium">Pomocnik</th><th className="px-1 py-1 font-medium">Pomocnik</th><th className="px-1 py-1 font-medium">Pomocnik</th><th className="px-1 py-1 font-medium">Uwagi</th><th />
                      </tr></thead>
                      <tbody>
                        {ws.map((w) => {
                          const pr = problemyWiersza.get(w.klucz) ?? [];
                          const blad = pr.some((p) => p.poziom === 'blad');
                          return (
                            <tr key={w.klucz} className={`border-t border-zinc-100 align-top ${blad ? 'bg-rose-50' : pr.length ? 'bg-amber-50' : ''}`}>
                              <td className="px-2 py-1"><input value={w.nazwa} onChange={(e) => zmien(w.klucz, (x) => ({ ...x, nazwa: e.target.value }))} className="pole px-1.5 py-1 text-xs" aria-label="Rejon / trasa" /></td>
                              <td className="px-1 py-1">
                                <WyborAuta kluczWiersza={w.klucz} value={w.pojazdId} onChange={(v) => zmien(w.klucz, (x) => ({ ...x, pojazdId: v }))} pojazdy={pojazdy} gdzie={gdzieAuto} data={data} />
                              </td>
                              <td className="px-1 py-1"><WyborOsoby {...wspolne} kluczWiersza={w.klucz} label="Kierowca" value={w.kierowcaId} onChange={(v) => zmien(w.klucz, (x) => ({ ...x, kierowcaId: v }))} /></td>
                              {[0, 1, 2].map((k) => (
                                <td key={k} className="px-1 py-1"><WyborOsoby {...wspolne} kluczWiersza={w.klucz} label={`Pomocnik ${k + 1}`} value={w.pomocnicy[k]} onChange={(v) => zmien(w.klucz, (x) => ({ ...x, pomocnicy: x.pomocnicy.map((p, i) => (i === k ? v : p)) }))} /></td>
                              ))}
                              <td className="px-1 py-1"><input value={w.uwagi} onChange={(e) => zmien(w.klucz, (x) => ({ ...x, uwagi: e.target.value }))} className="pole min-w-24 px-1.5 py-1 text-xs" aria-label="Uwagi" /></td>
                              <td className="whitespace-nowrap px-1 py-1 text-zinc-400">
                                <button onClick={() => przesun(w.klucz, -1)} aria-label="W górę" className="px-0.5 hover:text-zinc-800">↑</button>
                                <button onClick={() => przesun(w.klucz, 1)} aria-label="W dół" className="px-0.5 hover:text-zinc-800">↓</button>
                                <button onClick={() => usun(w.klucz)} aria-label="Usuń wiersz" className="px-0.5 hover:text-rose-600">✕</button>
                              </td>
                            </tr>
                          );
                        })}
                        {ws.filter((w) => problemyWiersza.has(w.klucz)).length > 0 && (
                          <tr><td colSpan={8} className="px-2 pb-2">
                            <ul className="space-y-0.5">
                              {[...new Map(ws.flatMap((w) => problemyWiersza.get(w.klucz) ?? []).map((p) => [p.tekst, p])).values()].map((p) => (
                                <li key={p.tekst} className={p.poziom === 'blad' ? 'text-rose-700' : 'text-amber-700'}>{p.poziom === 'blad' ? '✕' : '!'} {p.tekst}</li>
                              ))}
                            </ul>
                          </td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-14 xl:self-start">
          <section className="karta p-3">
            <div className="flex items-center"><h2 className="text-sm font-semibold">Nieobecni ({nieobecni.length})</h2>
              {nieobecni.some((o) => przypisani.has(o.id)) && <button onClick={usunNieobecnych} className="ml-auto text-xs text-rose-700 underline">usuń z rozpiski</button>}
            </div>
            <ul className="mt-2 space-y-1 text-xs">
              {nieobecni.map((o) => (
                <li key={o.id} className={przypisani.has(o.id) ? 'font-medium text-rose-700' : 'text-zinc-600'}>
                  {o.etykieta} · {nieob[o.id].typ}{nieob[o.id].status === 'wniosek' && ' (wniosek)'}{przypisani.has(o.id) && ' — W ROZPISCE!'}
                </li>
              ))}
              {!nieobecni.length && <li className="text-zinc-400">brak</li>}
            </ul>
          </section>
          <section className="karta p-3">
            <h2 className="text-sm font-semibold">Bez przydziału ({nieprzypisani.length})</h2>
            <p className="text-xs text-zinc-500">obecni, ale nieujęci w rozpisce</p>
            <ul className="mt-2 max-h-96 space-y-0.5 overflow-y-auto text-xs text-zinc-700">
              {nieprzypisani.map((o) => <li key={o.id}>{o.etykieta}</li>)}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
