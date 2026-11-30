import { wymagajSerwisu } from '@/lib/auth';
import { MojeHaslo } from '@/components/formularze-kont';

export const metadata = { title: 'Konto serwisu' };

export default async function KontoSerwisu() {
  const u = await wymagajSerwisu();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Konto serwisu</h1>
      <p className="text-sm text-zinc-600">{u.nazwa} · login <b>{u.login}</b></p>
      <MojeHaslo />
    </div>
  );
}
