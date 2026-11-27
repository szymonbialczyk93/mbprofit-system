'use client';
import { useActionState } from 'react';
import { zapiszZgloszenie, type StanFormularza } from '@/app/(biuro)/zgloszenia/actions';
import { OdbiorcaPola } from './odbiorca';
import type { Slowniki } from '@/lib/slowniki';

type Dane = Partial<{
  id: number; zglaszajacy: string; zrodlo: string; rodzaj: string; kategoria: string; typDeklaracji: string; sektor: string;
  ulica: string; numer: string; miejscowosc: string; opis: string; uwagi: string; termin: string | null;
  odbiorcaTyp: string; odbiorcaKod: string; kierowcaId: string | null;
}>;

type Props = {
  slowniki: Slowniki; kierowcy: { id: string; etykieta: string; maPin: boolean }[]; brygady: string[]; ulice: string[];
  dane?: Dane; domyslnyTermin: string;
};

function Wybor({ name, label, lista, value, pusta = '—' }: { name: string; label: string; lista: { kod: string; nazwa: string }[]; value?: string; pusta?: string }) {
  return (
    <div>
      <label className="etykieta" htmlFor={name}>{label}</label>
      <select id={name} name={name} className="pole" defaultValue={value ?? ''}>
        <option value="">{pusta}</option>
        {lista.map((p) => <option key={p.kod} value={p.kod}>{p.nazwa === p.kod ? p.kod : `${p.nazwa}`}</option>)}
      </select>
    </div>
  );
}

export function FormularzZgloszenia({ slowniki, kierowcy, brygady, ulice, dane = {}, domyslnyTermin }: Props) {
  const [stan, akcja, trwa] = useActionState<StanFormularza, FormData>(zapiszZgloszenie, {});
  return (
    <form action={akcja} className="space-y-6">
      {dane.id && <input type="hidden" name="id" value={dane.id} />}
      <section className="karta grid gap-4 p-5 sm:grid-cols-4">
        <h2 className="text-sm font-semibold sm:col-span-4">Skąd zgłoszenie</h2>
        <Wybor name="zrodlo" label="Źródło" lista={slowniki.zrodlo} value={dane.zrodlo ?? 'EMEDIA'} />
        <div>
          <label className="etykieta" htmlFor="zglaszajacy">Zgłaszający</label>
          <input id="zglaszajacy" name="zglaszajacy" className="pole" defaultValue={dane.zglaszajacy ?? 'MPO'} />
        </div>
        <Wybor name="rodzaj" label="Rodzaj" lista={slowniki.rodzaj} value={dane.rodzaj ?? 'brak_odbioru'} />
        <Wybor name="kategoria" label="Kategoria" lista={slowniki.kategoria} value={dane.kategoria} pusta="— automatycznie z opisu —" />
      </section>

      <section className="karta grid gap-4 p-5 sm:grid-cols-6">
        <h2 className="text-sm font-semibold sm:col-span-6">Gdzie i co</h2>
        <div className="sm:col-span-3">
          <label className="etykieta" htmlFor="ulica">Ulica / osiedle *</label>
          <input id="ulica" name="ulica" list="ulice" className="pole" defaultValue={dane.ulica} required autoComplete="off" />
          <datalist id="ulice">{ulice.map((u) => <option key={u} value={u} />)}</datalist>
        </div>
        <div>
          <label className="etykieta" htmlFor="numer">Numer</label>
          <input id="numer" name="numer" className="pole" defaultValue={dane.numer} />
        </div>
        <div className="sm:col-span-2">
          <label className="etykieta" htmlFor="miejscowosc">Miejscowość</label>
          <input id="miejscowosc" name="miejscowosc" className="pole" defaultValue={dane.miejscowosc ?? 'Kraków'} />
        </div>
        <div className="sm:col-span-2"><Wybor name="sektor" label="Sektor" lista={slowniki.sektor} value={dane.sektor} /></div>
        <div className="sm:col-span-2"><Wybor name="typ_deklaracji" label="Typ deklaracji" lista={slowniki.typ_deklaracji} value={dane.typDeklaracji} /></div>
        <div className="sm:col-span-2">
          <label className="etykieta" htmlFor="termin">Termin realizacji</label>
          <input id="termin" name="termin" type="date" className="pole" defaultValue={dane.termin ?? domyslnyTermin} />
        </div>
        <div className="sm:col-span-6">
          <label className="etykieta" htmlFor="opis">Opis zgłoszenia *</label>
          <textarea id="opis" name="opis" rows={3} className="pole" defaultValue={dane.opis} required placeholder="np. BIO w workach na liście, brak odbioru od wtorku" />
        </div>
        <div className="sm:col-span-6">
          <label className="etykieta" htmlFor="uwagi">Uwagi (widoczne dla kierowcy)</label>
          <textarea id="uwagi" name="uwagi" rows={2} className="pole" defaultValue={dane.uwagi} placeholder="np. kod do bramy, kontakt do zgłaszającego" />
        </div>
      </section>

      <section className="karta space-y-3 p-5">
        <h2 className="text-sm font-semibold">Komu przekazać</h2>
        <OdbiorcaPola kierowcy={kierowcy} brygady={brygady} domyslnie={{ typ: dane.odbiorcaTyp ?? 'wewnetrzny', kierowcaId: dane.kierowcaId ?? null, kod: dane.odbiorcaKod ?? '' }} />
      </section>

      {stan.blad && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{stan.blad}</p>}
      <div className="flex gap-3">
        <button className="przycisk" disabled={trwa}>{trwa ? 'Zapisywanie…' : dane.id ? 'Zapisz zmiany' : 'Zapisz zgłoszenie'}</button>
        <a href={dane.id ? `/zgloszenia/${dane.id}` : '/zgloszenia'} className="przycisk-jasny">Anuluj</a>
      </div>
    </form>
  );
}
