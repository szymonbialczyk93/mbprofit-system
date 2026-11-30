import { redirect } from 'next/navigation';
import { pobierzUzytkownika, pobierzKierowce, pobierzSerwis } from '@/lib/auth';

export default async function Start() {
  if (await pobierzUzytkownika()) redirect('/zgloszenia');
  if (await pobierzSerwis()) redirect('/serwis');
  if (await pobierzKierowce()) redirect('/kierowca');
  redirect('/logowanie');
}
