import 'server-only';
import { createDb, type Db } from './client';

// jedna instancja na proces (także przy przeładowaniach w trybie dev)
const g = globalThis as unknown as { __db?: Promise<Db> };
export const getDb = (): Promise<Db> => (g.__db ??= createDb());
