'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Zakladki({ wnioski }: { wnioski: number }) {
  const path = usePathname();
  const z = [
    { href: '/urlopy', nazwa: 'Kalendarz dostępności' },
    { href: '/urlopy/wnioski', nazwa: 'Wnioski', licznik: wnioski },
    { href: '/urlopy/nowy', nazwa: '+ Dodaj nieobecność' },
    { href: '/urlopy/limity', nazwa: 'Limity i saldo' },
  ];
  return (
    <nav className="flex flex-wrap gap-1 border-b border-zinc-200">
      {z.map((t) => {
        const akt = path === t.href;
        return (
          <Link key={t.href} href={t.href} aria-current={akt ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${akt ? 'border-marka font-medium text-marka' : 'border-transparent text-zinc-600 hover:text-zinc-900'}`}>
            {t.nazwa}{!!t.licznik && <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 text-xs text-amber-800">{t.licznik}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
