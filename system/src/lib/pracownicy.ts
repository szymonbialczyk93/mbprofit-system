export const STATUSY_PRACOWNIKOW = ['aktywny', 'do_wyjasnienia', 'zwolniony', 'wyrejestrowany'] as const;
export const STATUSY_Z_DOSTEPEM = ['aktywny', 'do_wyjasnienia'];

export const statusPozwalaNaLogowanie = (status: string) => STATUSY_Z_DOSTEPEM.includes(status);
