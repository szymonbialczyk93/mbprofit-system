import Link from 'next/link';
import { wymagajBiura } from '@/lib/auth';
import { wylogujBiuro } from '@/app/logowanie/actions';
import { Nawigacja } from './nawigacja';
import { liczbaWnioskow } from '@/lib/urlopy';
import { licznikiFloty } from '@/lib/flota';
import { liczbaGotowych } from '@/lib/serwis';
import { liczbaPrzegladowPoTerminie } from '@/lib/przeglady';

export default async function BiuroLayout({ children }: { children: React.ReactNode }) {
  const u = await wymagajBiura();
  const [flota, gotowe, przegladyPo] = await Promise.all([licznikiFloty(u.rola === 'admin'), liczbaGotowych(u.rola === 'admin'), liczbaPrzegladowPoTerminie(u.rola === 'admin')]);
  const linki = [
    { href: '/zgloszenia', nazwa: 'Zgłoszenia' },
    { href: '/rozpiska', nazwa: 'Rozpiska' },
    { href: '/urlopy', nazwa: 'Urlopy', licznik: await liczbaWnioskow() },
    { href: '/flota', nazwa: 'Flota', licznik: flota.poTerminie + flota.usterki + gotowe + przegladyPo, tytul: `${flota.poTerminie} terminów po czasie, ${przegladyPo} przeglądów po terminie, ${flota.usterki} otwartych usterek, ${gotowe} aut gotowych do odbioru z serwisu` },
    { href: '/statystyki', nazwa: 'Statystyki' },
    { href: '/slowniki', nazwa: 'Słowniki' },
    ...(u.rola === 'admin' ? [{ href: '/uzytkownicy', nazwa: 'Użytkownicy' }] : []),
  ];
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-zinc-200 bg-white print:hidden">
        <div className="mx-auto flex min-h-14 max-w-[96rem] flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2">
          <Link href="/zgloszenia" className="flex items-center gap-2 font-semibold">
            <img src="/ikona.svg" alt="" className="h-7 w-7" /> MBPROFIT
          </Link>
          <div className="order-3 w-full lg:order-none lg:w-auto"><Nawigacja linki={linki} /></div>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <Link href="/konto" className="text-zinc-600 hover:text-zinc-900" title="Moje konto">{u.nazwa}</Link>
            <form action={wylogujBiuro}><button className="text-zinc-500 hover:text-zinc-900">Wyloguj</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[96rem] flex-1 px-4 py-6 print:p-0">{children}</main>
    </div>
  );
}
