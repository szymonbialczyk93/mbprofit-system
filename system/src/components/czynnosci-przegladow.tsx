import { TYPY_PRZEGLADOW } from '@/lib/przeglady-stan';

/** Wymiany z planu przeglądów wykonane w ramach naprawy (liczą się jako „ostatnia wymiana”) — biuro i serwis */
export function CzynnosciPrzegladow({ className = 'sm:col-span-6' }: { className?: string }) {
  return (
    <fieldset className={`text-sm ${className}`}><legend className="etykieta">Wymiany z planu przeglądów (zerują licznik przeglądu):</legend>
      {TYPY_PRZEGLADOW.map((t) => <label key={t.kod} className="mr-4 inline-flex items-center gap-1.5"><input type="checkbox" name="czynnosc" value={t.kod} /> {t.nazwa}</label>)}
    </fieldset>
  );
}
