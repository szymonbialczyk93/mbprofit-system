import { redirect } from 'next/navigation';
import { pobierzUzytkownika, pobierzKierowce } from '@/lib/auth';

export default async function Start() {
  if (await pobierzUzytkownika()) redirect('/zgloszenia');
  if (await pobierzKierowce()) redirect('/kierowca');
  redirect('/logowanie');
}
