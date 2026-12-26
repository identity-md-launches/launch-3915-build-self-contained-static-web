import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// base "./" keeps every asset URL relative, so dist/ works under an IPFS gateway path.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 900 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
