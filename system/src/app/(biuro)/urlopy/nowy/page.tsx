import { aktywniPracownicy, TYPY_NIEOBECNOSCI } from '@/lib/urlopy';
import { etykietaPracownika } from '@/lib/slowniki';
import { dzisISO } from '@/lib/zgloszenia';
import { FormularzNieobecnosci } from './formularz';

export const metadata = { title: 'Urlopy — dodaj' };

export default async function NowaNieobecnosc() {
  const ludzie = await aktywniPracownicy();
  return (
    <div className="max-w-2xl">
      <FormularzNieobecnosci
        pracownicy={ludzie.map((p) => ({ id: p.id, etykieta: etykietaPracownika(p) }))}
        typy={TYPY_NIEOBECNOSCI.map((t) => ({ kod: t.kod, nazwa: t.nazwa }))}
        dzis={dzisISO()}
      />
    </div>
  );
}
