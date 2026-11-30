import 'server-only';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { dzisISO } from './zgloszenia';
import { stanTerminu } from './flota';

export type AktualnyDokument = { id: number; pracownikId: string; typ: string; dataDo: string; numer: string };

/** Aktualny (najpóźniejszy) termin każdego rodzaju dokumentu dla każdego pracownika */
export async function aktualneDokumenty(): Promise<AktualnyDokument[]> {
  const db = await getDb();
  const r = (await db.execute(sql`
    select distinct on (pracownik_id, typ) id, pracownik_id, typ, data_do, numer
    from pracownicy_terminy order by pracownik_id, typ, data_do desc`)) as unknown as { rows: { id: number; pracownik_id: string; typ: string; data_do: string | Date; numer: string }[] };
  return r.rows.map((x) => ({ id: x.id, pracownikId: x.pracownik_id, typ: x.typ, numer: x.numer, dataDo: typeof x.data_do === 'string' ? x.data_do : new Date(x.data_do).toISOString().slice(0, 10) }));
}

/** Dokumenty kierowców kończące się w ciągu `dni` lub przeterminowane (do przypomnień) */
export async function dokumentyDoPrzypomnienia(dni = 30) {
  const granica = dzisISO(dni);
  return (await aktualneDokumenty()).filter((d) => d.dataDo <= granica).map((d) => ({ ...d, stan: stanTerminu(d.dataDo) }));
}
