import os from 'node:os';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

function detectLanApiBase() {
  try {
    const nets = os.networkInterfaces();
    for (const ifaces of Object.values(nets)) {
      for (const iface of ifaces || []) {
        if (iface.family === 'IPv4' && !iface.internal && !iface.address.startsWith('169.254.')) {
          return `http://${iface.address}:8000`;
        }
      }
    }
  } catch {
    // Ignore interface detection errors
  }
  return '';
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    'import.meta.env.VITE_LAN_API_BASE': JSON.stringify(detectLanApiBase()),
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
