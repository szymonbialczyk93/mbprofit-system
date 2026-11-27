import Link from 'next/link';
import { FormularzBiura } from './formularz';

export const metadata = { title: 'Logowanie' };

export default function Logowanie() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="karta w-full max-w-sm p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <img src="/ikona.svg" alt="" className="h-10 w-10" />
          <div>
            <h1 className="text-lg font-semibold">MBPROFIT</h1>
            <p className="text-sm text-zinc-500">Panel biura</p>
          </div>
        </div>
        <FormularzBiura />
        <p className="mt-6 text-center text-sm text-zinc-500">
          Kierowca? <Link href="/kierowca/logowanie" className="font-medium text-marka underline">Logowanie kierowcy</Link>
        </p>
      </div>
    </main>
  );
}
