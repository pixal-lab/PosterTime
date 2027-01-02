import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // Rutas relativas por defecto para funcionar en cualquier subruta de GitHub Pages
  // sin depender del nombre del repositorio, permitiendo sobreescribir con VITE_BASE_PATH.
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@data': path.resolve(__dirname, './data'),
    },
  },
  server: {
    watch: {
      // Evita que Vite recargue la página cuando `wrangler dev` escribe su SQLite local
      ignored: ['**/.wrangler/**', '**/worker/**'],
    },
  },
});
