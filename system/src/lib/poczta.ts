import 'server-only';

/** Wysyłka e-mail przez SMTP (np. Microsoft 365: smtp.office365.com:587). Bez konfiguracji zwraca false. */
export async function wyslijMail(do_: string, temat: string, tekst: string, html?: string): Promise<boolean> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !do_) return false;
  const nodemailer = await import('nodemailer');
  const t = nodemailer.createTransport({ host: SMTP_HOST, port: Number(SMTP_PORT || 587), secure: Number(SMTP_PORT) === 465, auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined });
  await t.sendMail({ from: SMTP_FROM || SMTP_USER, to: do_, subject: temat, text: tekst, html });
  return true;
}
