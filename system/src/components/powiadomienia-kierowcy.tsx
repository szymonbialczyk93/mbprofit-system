'use client';
import { useEffect, useState } from 'react';
import { zapiszSubskrypcje, usunSubskrypcje, wyslijTestowe } from '@/app/kierowca/powiadomienia';

type Stan = 'sprawdzam' | 'brak' | 'ios-ekran' | 'zablokowane' | 'wylaczone' | 'wlaczone' | 'blad-serwera';

function kluczDoBajtow(base64: string) {
  const b = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
}
const takiSamKlucz = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);

function opisUrzadzenia() {
  const ua = navigator.userAgent;
  const sys = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'inne';
  const prz = /EdgA?\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return [sys, prz].filter(Boolean).join(' · ');
}

const naIPhonie = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const zainstalowana = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function PowiadomieniaKierowcy({ klucz }: { klucz: string | null }) {
  const [stan, setStan] = useState<Stan>('sprawdzam');
  const [komunikat, setKomunikat] = useState('');
  const [trwa, setTrwa] = useState(false);

  useEffect(() => {
    (async () => {
      if (!klucz) return setStan('blad-serwera');
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        return setStan(naIPhonie() && !zainstalowana() ? 'ios-ekran' : 'brak');
      }
      try {
        const rej = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
        if (Notification.permission === 'denied') return setStan('zablokowane');
        let sub = await rej.pushManager.getSubscription();
        // klucz serwera się zmienił (np. nowa instalacja) — stara subskrypcja jest bezużyteczna
        if (sub && !takiSamKlucz(sub.options.applicationServerKey, kluczDoBajtow(klucz))) { await sub.unsubscribe(); sub = null; }
        if (sub && Notification.permission === 'granted') {
          await zapiszSubskrypcje(sub.toJSON(), opisUrzadzenia()); // po ponownym zalogowaniu przypina telefon do nowej sesji
          return setStan('wlaczone');
        }
        setStan('wylaczone');
      } catch {
        setStan('brak');
      }
    })();
  }, [klucz]);

  async function wlacz() {
    if (!klucz) return;
    setTrwa(true); setKomunikat('');
    try {
      const zgoda = await Notification.requestPermission();
      if (zgoda !== 'granted') { setStan(zgoda === 'denied' ? 'zablokowane' : 'wylaczone'); return; }
      const rej = await navigator.serviceWorker.ready;
      const sub = await rej.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kluczDoBajtow(klucz) });
      const r = await zapiszSubskrypcje(sub.toJSON(), opisUrzadzenia());
      if (!r.ok) { await sub.unsubscribe(); setKomunikat(r.blad ?? 'Nie udało się włączyć.'); return; }
      setStan('wlaczone');
      setKomunikat('Włączone. Wysyłam powiadomienie próbne…');
      let t = await wyslijTestowe();
      if (!t.ok) { // świeżo utworzona subskrypcja bywa przez chwilę niedostępna w usłudze push — jedna ponowna próba
        await new Promise((r) => setTimeout(r, 4000));
        await zapiszSubskrypcje(sub.toJSON(), opisUrzadzenia());
        t = await wyslijTestowe();
      }
      setKomunikat(t.ok ? 'Włączone. Powinno przyjść powiadomienie próbne.' : (t.blad ?? ''));
    } catch (e) {
      setKomunikat(`Nie udało się włączyć powiadomień (${e instanceof Error ? e.message : 'błąd'}).`);
    } finally { setTrwa(false); }
  }

  async function wylacz() {
    setTrwa(true); setKomunikat('');
    try {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (sub) { await usunSubskrypcje(sub.endpoint); await sub.unsubscribe(); }
      setStan('wylaczone');
    } finally { setTrwa(false); }
  }

  async function test() {
    setTrwa(true);
    const t = await wyslijTestowe();
    setKomunikat(t.ok ? 'Wysłano powiadomienie próbne.' : (t.blad ?? ''));
    setTrwa(false);
  }

  if (stan === 'sprawdzam' || stan === 'blad-serwera') return null;
  const ramka = 'mb-4 rounded-lg border p-3 text-sm';
  if (stan === 'wlaczone') return (
    <div className={`${ramka} border-emerald-200 bg-emerald-50 text-emerald-900`}>
      <div className="flex items-center justify-between gap-2">
        <span>🔔 Powiadomienia o nowych zgłoszeniach włączone</span>
        <span className="flex shrink-0 gap-3 text-xs">
          <button type="button" className="underline" onClick={test} disabled={trwa}>próba</button>
          <button type="button" className="underline" onClick={wylacz} disabled={trwa}>wyłącz</button>
        </span>
      </div>
      {komunikat && <p className="mt-1 text-xs">{komunikat}</p>}
    </div>
  );
  if (stan === 'wylaczone') return (
    <div className={`${ramka} border-marka/30 bg-marka/5`}>
      <p className="mb-2">Włącz powiadomienia, żeby telefon dał znać o nowym zgłoszeniu, nawet gdy aplikacja jest zamknięta.</p>
      <button type="button" className="przycisk w-full py-2.5 text-base" onClick={wlacz} disabled={trwa}>{trwa ? 'Włączanie…' : '🔔 Włącz powiadomienia'}</button>
      {komunikat && <p className="mt-2 text-xs text-rose-700">{komunikat}</p>}
    </div>
  );
  if (stan === 'ios-ekran') return (
    <div className={`${ramka} border-amber-200 bg-amber-50 text-amber-900`}>
      <p className="font-medium">🔔 Powiadomienia na iPhonie</p>
      <p className="mt-1">Najpierw dodaj aplikację do ekranu: w Safari stuknij <b>Udostępnij</b> (kwadrat ze strzałką) → <b>Do ekranu początkowego</b>. Potem otwórz MBPROFIT z ikony na ekranie i włącz powiadomienia. Wymaga iOS 16.4 lub nowszego.</p>
    </div>
  );
  if (stan === 'zablokowane') return (
    <div className={`${ramka} border-amber-200 bg-amber-50 text-amber-900`}>
      <p className="font-medium">🔕 Powiadomienia są zablokowane</p>
      <p className="mt-1">Odblokuj je w ustawieniach: <b>Android</b> — kłódka obok adresu strony → Uprawnienia → Powiadomienia → Zezwalaj; <b>iPhone</b> — Ustawienia → Powiadomienia → MBPROFIT. Potem odśwież stronę.</p>
    </div>
  );
  return (
    <p className="mb-4 text-xs text-zinc-500">Ta przeglądarka nie obsługuje powiadomień. Nowe zgłoszenia pojawiają się na liście (odświeża się co minutę).</p>
  );
}
