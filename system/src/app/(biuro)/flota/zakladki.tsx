'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function ZakladkiFloty({ terminy, poTerminie, usterki, przeglady, przegladyPo }: { terminy: number; poTerminie: number; usterki: number; przeglady: number; przegladyPo: number }) {
  const path = usePathname();
  const z = [
    { href: '/flota', nazwa: 'Pojazdy', akt: path === '/flota' || /^\/flota\/V/.test(path) },
    { href: '/flota/terminy', nazwa: 'Terminy', licznik: terminy, czerwony: poTerminie > 0, akt: path === '/flota/terminy' },
    { href: '/flota/przeglady', nazwa: 'Przeglądy', licznik: przeglady, czerwony: przegladyPo > 0, akt: path === '/flota/przeglady' },
    { href: '/flota/usterki', nazwa: 'Usterki', licznik: usterki, akt: path === '/flota/usterki' },
    { href: '/flota/koszty', nazwa: 'Koszty', akt: path === '/flota/koszty' },
  ];
  return (
    <nav className="flex flex-wrap gap-1 border-b border-zinc-200">
      {z.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.akt ? 'page' : undefined}
          className={`-mb-px border-b-2 px-3 py-2 text-sm ${t.akt ? 'border-marka font-medium text-marka' : 'border-transparent text-zinc-600 hover:text-zinc-900'}`}>
          {t.nazwa}{!!t.licznik && <span className={`ml-1.5 rounded-full px-1.5 text-xs ${t.czerwony ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>{t.licznik}</span>}
        </Link>
      ))}
    </nav>
  );
}
