'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { dodajZdjecieKierowcy } from '@/app/kierowca/actions';

/** Odświeża listę co minutę, żeby nowe zgłoszenia pojawiały się bez przeładowania */
export function Odswiezanie({ co = 60 }: { co?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, co * 1000);
    const naWidok = () => document.visibilityState === 'visible' && router.refresh();
    document.addEventListener('visibilitychange', naWidok);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', naWidok); };
  }, [router, co]);
  return null;
}

/** Pomniejsza zdjęcie z aparatu (max 1600 px, JPEG) przed wysłaniem — oszczędza transfer w trasie */
export async function pomniejsz(plik: File): Promise<Blob> {
  const bmp = await createImageBitmap(plik);
  const skala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * skala); c.height = Math.round(bmp.height * skala);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, err) => c.toBlob((b) => (b ? ok(b) : err(new Error('Błąd konwersji'))), 'image/jpeg', 0.82));
}

export function DodajZdjecie({ id }: { id: number }) {
  const ref = useRef<HTMLInputElement>(null);
  const [stan, setStan] = useState<string>('');
  const [trwa, start] = useTransition();
  const router = useRouter();
  const wyslij = (plik: File) => start(async () => {
    setStan('Wysyłanie…');
    try {
      const fd = new FormData();
      fd.append('id', String(id));
      fd.append('zdjecie', new File([await pomniejsz(plik)], 'zdjecie.jpg', { type: 'image/jpeg' }));
      const r = await dodajZdjecieKierowcy(fd);
      setStan(r.blad ? `Błąd: ${r.blad}` : 'Zdjęcie dodane ✓');
      router.refresh();
    } catch {
      setStan('Nie udało się wysłać zdjęcia — spróbuj ponownie.');
    }
    if (ref.current) ref.current.value = '';
  });
  return (
    <div>
      <input ref={ref} type="file" accept="image/*" capture="environment" className="sr-only" id={`foto-${id}`}
        onChange={(e) => e.target.files?.[0] && wyslij(e.target.files[0])} />
      <label htmlFor={`foto-${id}`} className={`przycisk-jasny w-full py-3 text-base ${trwa ? 'pointer-events-none opacity-50' : ''}`}>📷 Zrób / dodaj zdjęcie</label>
      {stan && <p className="mt-2 text-center text-sm text-zinc-600" role="status">{stan}</p>}
    </div>
  );
}

/** Przyciski wyniku z rozwijanym wyborem powodu dla „nie da się” */
export function Wynik({ id, powody, akcja }: { id: number; powody: { kod: string; nazwa: string }[]; akcja: (fd: FormData) => Promise<void> }) {
  const [nie, setNie] = useState(false);
  return (
    <div className="space-y-3">
      {!nie ? (
        <div className="grid grid-cols-2 gap-3">
          <form action={akcja}>
            <input type="hidden" name="id" value={id} /><input type="hidden" name="wynik" value="zrealizowane" />
            <button className="w-full rounded-lg bg-emerald-600 py-4 text-base font-semibold text-white active:bg-emerald-700">✓ Zrobione</button>
          </form>
          <button onClick={() => setNie(true)} className="w-full rounded-lg bg-rose-600 py-4 text-base font-semibold text-white active:bg-rose-700">✕ Nie da się</button>
        </div>
      ) : (
        <form action={akcja} className="space-y-3 rounded-lg border border-rose-200 bg-rose-50 p-3">
          <input type="hidden" name="id" value={id} /><input type="hidden" name="wynik" value="niezrealizowane" />
          <label className="etykieta text-sm" htmlFor={`powod-${id}`}>Dlaczego?</label>
          <select id={`powod-${id}`} name="powod" className="pole py-3 text-base" required defaultValue="">
            <option value="" disabled>— wybierz powód —</option>
            {powody.map((p) => <option key={p.kod} value={p.kod}>{p.nazwa}</option>)}
          </select>
          <input name="komentarz" className="pole py-3 text-base" placeholder="Komentarz (opcjonalnie)" />
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setNie(false)} className="przycisk-jasny py-3">Wróć</button>
            <button className="rounded-lg bg-rose-600 py-3 font-semibold text-white">Zapisz</button>
          </div>
        </form>
      )}
    </div>
  );
}
