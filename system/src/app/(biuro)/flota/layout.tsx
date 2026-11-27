import { licznikiFloty } from '@/lib/flota';
import { ZakladkiFloty } from './zakladki';

export default async function FlotaLayout({ children }: { children: React.ReactNode }) {
  const l = await licznikiFloty();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Flota</h1>
      <ZakladkiFloty terminy={l.terminy} poTerminie={l.poTerminie} usterki={l.usterki} />
      {children}
    </div>
  );
}
