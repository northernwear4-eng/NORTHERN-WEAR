import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { routePreload } from './build/routePreload.js';
import { previewPrerendered } from './build/previewPrerendered.js';
import { photos } from './src/config/photos.js';
import { srcSet } from './src/lib/media.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Same-origin API in development and preview, so the refresh cookie just works.
// API_PROXY lets a second API (another port or database) sit behind the dev server.
// sitemap.xml and robots.txt are built by the API from what's published, so they come from there too.
const apiProxy = Object.fromEntries(['/api', '/sitemap.xml', '/robots.txt'].map((p) => [p, { target: process.env.API_PROXY || 'http://localhost:5000', changeOrigin: true }]));

// `isSsrBuild` is the second build step (src/entry-server.jsx), which renders the public
// pages to HTML at build time; see build/prerender.js.
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [
    react(),
    previewPrerendered(),
    routePreload({
      routerFile: path.resolve(__dirname, 'src/routes.jsx'),
      // The home page's first hero photo is what a phone paints largest: ask for it straight away.
      // Same srcset and sizes as <Img> in Hero.jsx, so the browser reuses this download.
      extra: {
        '': [{ rel: 'preload', as: 'image', imagesrcset: srcSet(photos.heroRobe), imagesizes: '(min-width: 768px) 50vw, 100vw', fetchpriority: 'high' }],
      },
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  // The server build runs on Node, which can't read named exports from these CommonJS
  // packages: bundle them in rather than importing them from node_modules.
  ssr: { noExternal: ['react-helmet-async'] },
  css: {
    preprocessorOptions: {
      scss: { api: 'modern-compiler', additionalData: `@use "@/styles/mixins" as *;\n` },
    },
  },
  server: {
    port: 5173,
    proxy: apiProxy,
  },
  preview: {
    port: 4173,
    proxy: apiProxy,
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      // Our own components, hooks and helpers only define things; none runs code just by
      // being imported (styles and main.jsx aside). Telling Rollup so lets a page that
      // imports Button from the ui barrel skip Select, Checkbox and the image compressor.
      treeshake: { moduleSideEffects: (id) => !/\/client\/src\/(components|hooks|lib|stores)\/.*\.jsx?$/.test(id) },
      // Long-lived vendor chunks for browsers; the server build leaves packages in node_modules.
      output: isSsrBuild
        ? {}
        : {
            manualChunks: {
              react: ['react', 'react-dom', 'react-router-dom'],
              query: ['@tanstack/react-query', 'axios', 'zustand'],
              forms: ['react-hook-form', '@hookform/resolvers', 'zod'],
            },
          },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
}));
