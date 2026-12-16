import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['onnxruntime-web'],
  },
  assetsInclude: ['**/*.wasm'],
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          prayer: ['adhan', '@capacitor/core', '@capacitor/local-notifications', '@capacitor/preferences'],
          tilawa: ['@tilawa/core', 'onnxruntime-web'],
        },
      },
    },
  },
  server: {
    port: 5179,
    host: true,
  },
  preview: {
    port: 4179,
    host: true,
  },
});
