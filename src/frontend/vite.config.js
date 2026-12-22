import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173, // must match CORS_ORIGINS on the backend
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    css: false,
    // Fixed values so tests never depend on a developer's .env / .env.local.
    env: {
      VITE_API_BASE_URL: 'http://api.test/api/v1',
      VITE_FIREBASE_API_KEY: '',
      VITE_CLOUDINARY_CLOUD_NAME: 'test-cloud',
      VITE_CLOUDINARY_UPLOAD_PRESET: 'test-preset',
    },
    coverage: {
      provider: 'v8',
      include: ['src/lib/**', 'src/components/ProtectedRoute.jsx', 'src/context/**'],
    },
  },
});
