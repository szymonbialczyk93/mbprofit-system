import { FormularzZgloszenia } from '@/components/formularz-zgloszenia';
import { pobierzSlowniki, pobierzKierowcow, pobierzBrygadyMpo } from '@/lib/slowniki';
import { pobierzUlice } from '@/lib/ulice';
import { dzisISO } from '@/lib/zgloszenia';

export const metadata = { title: 'Nowe zgłoszenie' };

export default async function NoweZgloszenie() {
  const [slowniki, kierowcy, brygady, ulice] = await Promise.all([pobierzSlowniki(), pobierzKierowcow(), pobierzBrygadyMpo(), pobierzUlice()]);
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-5 text-xl font-semibold">Nowe zgłoszenie</h1>
      <FormularzZgloszenia slowniki={slowniki} kierowcy={kierowcy} brygady={brygady} ulice={ulice} domyslnyTermin={dzisISO(1)} />
    </div>
  );
}
