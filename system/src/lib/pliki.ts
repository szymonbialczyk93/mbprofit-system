import 'server-only';
import path from 'node:path';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';

// Pliki (zdjęcia, PDF-y) zapisywane na dysku serwera — folder uploads/ objęty kopią zapasową na NAS
const KATALOG = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.UPLOADS_DIR || 'uploads');
const MAX = 15 * 1024 * 1024;

type Rodzaj = { ext: string; typ: string };
function rozpoznaj(buf: Buffer): Rodzaj | null {
  if (buf[0] === 0xff && buf[1] === 0xd8) return { ext: 'jpg', typ: 'image/jpeg' };
  if (buf[0] === 0x89 && buf[1] === 0x50) return { ext: 'png', typ: 'image/png' };
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return { ext: 'pdf', typ: 'application/pdf' };
  return null;
}

/** Zapis pliku po sprawdzeniu zawartości (nie nazwy): JPG, PNG, opcjonalnie PDF */
export async function zapiszPlik(plik: File, { pdf = false, max = MAX } = {}): Promise<string> {
  if (!plik || plik.size === 0) throw new Error('Brak pliku');
  if (plik.size > max) throw new Error(`Plik za duży (max ${Math.round(max / 1048576)} MB)`);
  const buf = Buffer.from(await plik.arrayBuffer());
  const r = rozpoznaj(buf);
  if (!r || (r.ext === 'pdf' && !pdf)) throw new Error(pdf ? 'Dozwolone pliki: JPG, PNG, PDF' : 'Dozwolone tylko zdjęcia JPG lub PNG');
  const miesiac = new Date().toISOString().slice(0, 7);
  const nazwa = `${miesiac}/${Date.now()}-${randomBytes(6).toString('hex')}.${r.ext}`;
  await mkdir(path.join(/*turbopackIgnore: true*/ KATALOG, miesiac), { recursive: true });
  await writeFile(path.join(/*turbopackIgnore: true*/ KATALOG, nazwa), buf);
  return nazwa;
}

export const zapiszZdjecie = (plik: File) => zapiszPlik(plik, { max: 6 * 1024 * 1024 });

export async function odczytajZdjecie(nazwa: string) {
  const pelna = path.resolve(/*turbopackIgnore: true*/ KATALOG, nazwa);
  if (!pelna.startsWith(KATALOG + path.sep)) throw new Error('Nieprawidłowa ścieżka');
  const typ = nazwa.endsWith('.png') ? 'image/png' : nazwa.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg';
  return { dane: await readFile(pelna), typ };
}
