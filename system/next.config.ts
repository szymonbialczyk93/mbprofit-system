import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Tailwind CSS v4 przez loader Turbopacka (konfiguracja z kreatora projektu)
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
  // PGlite (lokalny PostgreSQL w WASM) musi być ładowany z node_modules, nie bundlowany
  serverExternalPackages: ['@electric-sql/pglite'],
  experimental: {
    serverActions: { bodySizeLimit: '6mb' }, // zdjęcia z telefonów (pomniejszane w przeglądarce)
  },
};

export default nextConfig;
