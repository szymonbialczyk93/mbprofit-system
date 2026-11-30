import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Tailwind CSS v4 przez loader Turbopacka (konfiguracja z kreatora projektu)
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
  // PGlite (lokalny PostgreSQL w WASM) i web-push (powiadomienia) ładowane z node_modules, nie bundlowane
  serverExternalPackages: ['@electric-sql/pglite', 'web-push'],
  experimental: {
    serverActions: { bodySizeLimit: '6mb' }, // zdjęcia z telefonów (pomniejszane w przeglądarce)
  },
  // service worker powiadomień: zawsze świeża wersja, tylko skrypty z tej domeny
  async headers() {
    return [{
      source: '/sw.js',
      headers: [
        { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
      ],
    }];
  },
};

export default nextConfig;
