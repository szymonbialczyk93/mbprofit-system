import { liczbaWnioskow } from '@/lib/urlopy';
import { Zakladki } from './zakladki';

export default async function UrlopyLayout({ children }: { children: React.ReactNode }) {
  const n = await liczbaWnioskow();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Urlopy i nieobecności</h1>
      </div>
      <Zakladki wnioski={n} />
      {children}
    </div>
  );
}
