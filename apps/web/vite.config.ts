import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  // Caminhos relativos: o build funciona em qualquer subpasta do servidor.
  base: './',
  worker: { format: 'es' },
})
