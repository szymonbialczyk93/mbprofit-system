'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Nawigacja({ linki }: { linki: { href: string; nazwa: string; licznik?: number; tytul?: string }[] }) {
  const path = usePathname();
  return (
    <nav className="flex flex-wrap gap-1 text-sm">
      {linki.map((l) => {
        const aktywny = path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} aria-current={aktywny ? 'page' : undefined}
            className={`rounded-md px-3 py-1.5 ${aktywny ? 'bg-marka-jasna font-medium text-marka' : 'text-zinc-600 hover:bg-zinc-100'}`}>
            {l.nazwa}
            {!!l.licznik && <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 text-xs text-amber-800" title={l.tytul ?? 'do decyzji'}>{l.licznik}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
