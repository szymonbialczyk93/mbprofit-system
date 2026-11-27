import { statusInfo } from '@/lib/kategorie';

export function StatusZnacznik({ status }: { status: string }) {
  const s = statusInfo(status);
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${s.kolor}`}>{s.nazwa}</span>;
}
