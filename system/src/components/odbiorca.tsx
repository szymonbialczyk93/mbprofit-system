'use client';
import { useState } from 'react';

type Props = {
  kierowcy: { id: string; etykieta: string; maPin: boolean }[];
  brygady: string[];
  domyslnie?: { typ: string; kierowcaId: string | null; kod: string };
};

/** Wybór odbiorcy zgłoszenia: nasz kierowca / brygada MPO / inny */
export function OdbiorcaPola({ kierowcy, brygady, domyslnie }: Props) {
  const [typ, setTyp] = useState(domyslnie?.typ || 'wewnetrzny');
  const opcje = [
    { kod: 'wewnetrzny', nazwa: 'Nasz kierowca' },
    { kod: 'mpo', nazwa: 'Brygada MPO' },
    { kod: 'inny', nazwa: 'Inny odbiorca' },
  ];
  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="Komu przekazać" className="inline-flex rounded-md border border-zinc-300 bg-white p-0.5 text-sm">
        {opcje.map((o) => (
          <label key={o.kod} className={`cursor-pointer rounded px-3 py-1.5 ${typ === o.kod ? 'bg-marka text-white' : 'text-zinc-700 hover:bg-zinc-100'}`}>
            <input type="radio" name="odbiorca_typ" value={o.kod} checked={typ === o.kod} onChange={() => setTyp(o.kod)} className="sr-only" />
            {o.nazwa}
          </label>
        ))}
      </div>
      {typ === 'wewnetrzny' && (
        <div>
          <label className="etykieta" htmlFor="kierowca_id">Kierowca (zgłoszenie pojawi się w jego telefonie)</label>
          <select id="kierowca_id" name="kierowca_id" className="pole" defaultValue={domyslnie?.kierowcaId ?? ''}>
            <option value="">— nieprzypisane —</option>
            {kierowcy.map((k) => <option key={k.id} value={k.id}>{k.etykieta}{k.maPin ? '' : ' · brak PIN-u'}</option>)}
          </select>
        </div>
      )}
      {typ === 'mpo' && (
        <div>
          <label className="etykieta" htmlFor="brygada">Kod brygady MPO (kilka: rozdziel „/”, np. 6BSC/11BR)</label>
          <input id="brygada" name="brygada" list="brygady-mpo" className="pole uppercase" defaultValue={domyslnie?.typ === 'mpo' ? domyslnie.kod : ''} placeholder="np. 32BR" />
          <datalist id="brygady-mpo">{brygady.map((b) => <option key={b} value={b} />)}</datalist>
        </div>
      )}
      {typ === 'inny' && (
        <div>
          <label className="etykieta" htmlFor="inny_odbiorca">Odbiorca</label>
          <input id="inny_odbiorca" name="inny_odbiorca" list="inni-odbiorcy" className="pole" defaultValue={domyslnie?.typ === 'inny' ? domyslnie.kod : ''} placeholder="np. BOK, dział pojemników MPO" />
          <datalist id="inni-odbiorcy">{['BOK', 'MPO', 'Dział pojemników MPO', 'Dział szkód', 'REMONDIS'].map((b) => <option key={b} value={b} />)}</datalist>
        </div>
      )}
    </div>
  );
}
