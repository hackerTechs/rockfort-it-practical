import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      // Resolve the shared package to its TS source so the bundler compiles it
      // directly. The published build is CommonJS, and Rollup can't statically
      // see the names re-exported through `export *` from it; compiling the
      // source sidesteps that and gives better HMR in dev.
      '@rockfort/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
  build: {
    // Split heavy third-party libraries into their own chunks so the main
    // bundle stays small and vendor code is cached across app deploys.
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          dnd: ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities'],
          data: ['@tanstack/react-query', 'axios', 'zod'],
        },
      },
    },
  },
  server: {
    port: 5173,
    // In local dev, proxy API + socket to the backend so the browser only talks
    // to the Vite origin (avoids CORS fuss). Overridable via VITE_API_URL.
    proxy: {
      '/api': { target: process.env.VITE_API_URL || 'http://localhost:4000', changeOrigin: true },
      '/socket.io': {
        target: process.env.VITE_SOCKET_URL || 'http://localhost:4000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
