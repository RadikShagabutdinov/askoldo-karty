import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'client',
  plugins: [tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./client', import.meta.url)) } },
  build: {
    outDir: '../dist', emptyOutDir: true,
    rollupOptions: {
      onwarn(warning, warn) {
        // These directives target React Server Components. Vite builds this app for the browser.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('"use client"')) return;
        warn(warning);
      }
    }
  }
});
