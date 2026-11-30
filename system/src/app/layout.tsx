import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin', 'latin-ext'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin', 'latin-ext'] });

export const metadata: Metadata = {
  title: { default: 'MBPROFIT — system', template: '%s · MBPROFIT' },
  description: 'Zgłoszenia, flota, urlopy i rozpiska MBPROFIT',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/ikona.svg', apple: '/apple-touch-icon.png' },
  // iPhone: aplikacja dodana do ekranu początkowego (wymagane do powiadomień push na iOS)
  appleWebApp: { capable: true, title: 'MBPROFIT', statusBarStyle: 'default' },
};

export const viewport: Viewport = { themeColor: '#0f5e4b', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pl" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
