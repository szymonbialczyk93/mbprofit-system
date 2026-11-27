/** Poziomy wykres słupkowy jednej serii: etykieta i wartość jako tekst (czytelne też jako tabela), podpowiedź po najechaniu */
export function Slupki({ tytul, dane, jednostka = '', max: maxWiersze = 15, opis }: {
  tytul: string; dane: { etykieta: string; wartosc: number; dodatkowo?: string }[]; jednostka?: string; max?: number; opis?: string;
}) {
  const pokaz = dane.slice(0, maxWiersze);
  const max = Math.max(1, ...pokaz.map((d) => d.wartosc));
  return (
    <section className="karta p-5">
      <h2 className="text-sm font-semibold">{tytul}</h2>
      {opis && <p className="text-xs text-zinc-500">{opis}</p>}
      <table className="mt-3 w-full text-sm">
        <tbody>
          {pokaz.map((d) => (
            <tr key={d.etykieta} className="group" title={`${d.etykieta}: ${d.wartosc.toLocaleString('pl-PL')}${jednostka}${d.dodatkowo ? ` · ${d.dodatkowo}` : ''}`}>
              <th scope="row" className="w-2/5 truncate py-1 pr-3 text-left font-normal text-zinc-700">{d.etykieta}</th>
              <td className="py-1">
                <div className="flex items-center gap-2">
                  <div className="h-3 flex-1">
                    <div className="h-3 rounded-r bg-wykres group-hover:opacity-80" style={{ width: `${(d.wartosc / max) * 100}%`, minWidth: d.wartosc ? 2 : 0 }} />
                  </div>
                  <span className="w-20 text-right tabular-nums text-zinc-700">{d.wartosc.toLocaleString('pl-PL')}{jednostka}</span>
                </div>
              </td>
            </tr>
          ))}
          {!pokaz.length && <tr><td className="py-4 text-center text-zinc-400">brak danych</td></tr>}
        </tbody>
      </table>
      {dane.length > maxWiersze && <p className="mt-2 text-xs text-zinc-500">+ {dane.length - maxWiersze} pozostałych</p>}
    </section>
  );
}

export function Kafel({ etykieta, wartosc, pod }: { etykieta: string; wartosc: string; pod?: string }) {
  return (
    <div className="karta p-4">
      <p className="text-xs text-zinc-500">{etykieta}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{wartosc}</p>
      {pod && <p className="text-xs text-zinc-500">{pod}</p>}
    </div>
  );
}
