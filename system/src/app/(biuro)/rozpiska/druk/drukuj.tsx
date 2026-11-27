'use client';
import { useEffect } from 'react';

/** Otwiera okno drukowania po załadowaniu strony */
export function DrukujAuto() {
  useEffect(() => { const t = setTimeout(() => window.print(), 400); return () => clearTimeout(t); }, []);
  return <button onClick={() => window.print()} className="przycisk mb-4 print:hidden">Drukuj</button>;
}
