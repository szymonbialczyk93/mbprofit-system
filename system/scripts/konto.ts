// Konta biura z wiersza poleceń — przydatne po przeniesieniu bazy na serwer i gdy nikt nie może się zalogować.
//   npm run konto -- lista
//   npm run konto -- haslo <login>     nowe losowe hasło (wyświetlane raz), odblokowanie i aktywacja konta
import './env';
import { eq } from 'drizzle-orm';
import { createDb, migrateDb } from '../src/db/client';
import { uzytkownicy } from '../src/db/schema';
import { hashHasla, losoweHaslo } from '../src/lib/hasla';

async function main() {
  const [tryb, login] = process.argv.slice(2);
  const db = await createDb();
  await migrateDb(db);
  if (tryb === 'lista') {
    const lista = await db.select().from(uzytkownicy).orderBy(uzytkownicy.login);
    for (const u of lista) console.log(`  ${u.login.padEnd(24)} ${u.rola.padEnd(11)} ${u.aktywny ? 'aktywne' : 'WYŁĄCZONE'}  ${u.nazwa}`);
    if (!lista.length) console.log('  brak kont');
    return;
  }
  if (tryb === 'haslo' && login) {
    const haslo = losoweHaslo(16);
    const r = await db.update(uzytkownicy).set({ hasloHash: hashHasla(haslo), aktywny: true, bledneLogowania: 0, blokadaDo: null })
      .where(eq(uzytkownicy.login, login.trim().toLowerCase())).returning({ id: uzytkownicy.id });
    if (!r.length) throw new Error(`Nie ma konta „${login}”. Sprawdź: npm run konto -- lista`);
    console.log(`Nowe hasło dla „${login}”: ${haslo}\nZapisz je teraz (nie jest nigdzie zapisywane). Po zalogowaniu możesz je zmienić w zakładce Konto.`);
    return;
  }
  throw new Error('Użycie: npm run konto -- lista | haslo <login>');
}

main().then(() => process.exit(0)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
