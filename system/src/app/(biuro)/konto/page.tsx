import { wymagajBiura } from '@/lib/auth';
import { MojeHaslo } from '@/components/formularze-kont';

export const metadata = { title: 'Moje konto' };

export default async function Konto() {
  const u = await wymagajBiura();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Moje konto</h1>
      <p className="text-sm text-zinc-600">{u.nazwa} · login <b>{u.login}</b> · {u.rola}</p>
      <MojeHaslo />
    </div>
  );
}
