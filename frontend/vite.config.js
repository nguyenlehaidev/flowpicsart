import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'ui-vendor': ['sweetalert2', 'lucide-react', 'axios'],
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 86,
    allowedHosts: ['flowpicsart.nexoratech.com.vn', 'localhost', '127.0.0.1'],
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8088',
        changeOrigin: true,
      },
    },
  },
});
