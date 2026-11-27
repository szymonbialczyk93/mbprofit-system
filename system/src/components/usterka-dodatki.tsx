/** Zdjęcia (miniatury) i miejsce zgłoszenia usterki — w karcie pojazdu i na liście usterek */
export function UsterkaDodatki({ zdjecia, lat, lng, dokladnosc }: {
  zdjecia: { id: number }[]; lat: number | null; lng: number | null; dokladnosc: number | null;
}) {
  if (!zdjecia.length && lat === null) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {zdjecia.map((f) => (
        <a key={f.id} href={`/api/pliki/${f.id}`} target="_blank" rel="noreferrer" title="Otwórz zdjęcie w pełnym rozmiarze">
          <img src={`/api/pliki/${f.id}`} alt="Zdjęcie usterki" loading="lazy" className="h-20 w-20 rounded-md border border-zinc-200 object-cover hover:opacity-90" />
        </a>
      ))}
      {lat !== null && lng !== null && (
        <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer" className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-marka hover:bg-zinc-50">
          📍 miejsce zgłoszenia{dokladnosc ? ` (±${dokladnosc} m)` : ''}
        </a>
      )}
    </div>
  );
}
