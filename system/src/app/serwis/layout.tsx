import Link from 'next/link';
import { wymagajSerwisu } from '@/lib/auth';
import { wylogujBiuro } from '@/app/logowanie/actions';

// Panel serwisu zewnętrznego: tylko flota (dane aut, usterki, historia serwisowa). Bez dostępu do panelu biura.
export default async function SerwisLayout({ children }: { children: React.ReactNode }) {
  const u = await wymagajSerwisu();
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex min-h-14 max-w-5xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2">
          <Link href="/serwis" className="flex items-center gap-2 font-semibold">
            <img src="/ikona.svg" alt="" className="h-7 w-7" /> MBPROFIT <span className="font-normal text-zinc-500">· serwis</span>
          </Link>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <Link href="/serwis/konto" className="text-zinc-600 hover:text-zinc-900" title="Konto i hasło">{u.nazwa}</Link>
            <form action={wylogujBiuro}><button className="text-zinc-500 hover:text-zinc-900">Wyloguj</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5">{children}</main>
    </div>
  );
}
