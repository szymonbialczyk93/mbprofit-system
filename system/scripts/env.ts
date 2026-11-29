// Skrypty (db:import, db:eksport, konto…) czytają tę samą konfigurację co aplikacja:
// na serwerze `.env.production.local`, lokalnie `.env.local`. Zmienne ustawione w procesie mają pierwszeństwo.
import { existsSync } from 'node:fs';
import path from 'node:path';

for (const plik of ['.env.production.local', '.env.local']) {
  const p = path.resolve(process.cwd(), plik);
  if (existsSync(p)) process.loadEnvFile(p);
}
