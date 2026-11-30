import { licznikiFloty } from '@/lib/flota';
import { ZakladkiFloty } from './zakladki';
import { przegladyPojazdow } from '@/lib/przeglady';

export default async function FlotaLayout({ children }: { children: React.ReactNode }) {
  const [l, plan] = await Promise.all([licznikiFloty(), przegladyPojazdow()]);
  const stany = [...plan.values()].flat().map((x) => x.stan?.kod);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Flota</h1>
      <ZakladkiFloty terminy={l.terminy} poTerminie={l.poTerminie} usterki={l.usterki} przeglady={stany.filter((k) => k === 'po' || k === 'wkrotce').length} przegladyPo={stany.filter((k) => k === 'po').length} />
      {children}
    </div>
  );
}
