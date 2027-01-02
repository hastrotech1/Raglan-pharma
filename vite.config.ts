import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

/** Both set: the app shares its data through Appwrite. Neither: built-in data in the browser. */
function appwriteConfig(mode: string) {
  const { VITE_APPWRITE_ENDPOINT: endpoint, VITE_APPWRITE_PROJECT_ID: projectId } = loadEnv(mode, import.meta.dirname);
  if (!endpoint && !projectId) return null;
  if (!endpoint || !projectId) throw new Error('Set both VITE_APPWRITE_ENDPOINT and VITE_APPWRITE_PROJECT_ID, or neither.');
  return { endpoint: endpoint.replace(/\/+$/, ''), projectId };
}

export default defineConfig(({ mode }) => ({
  define: { __APPWRITE__: JSON.stringify(appwriteConfig(mode)) },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, '.') } },
  build: {
    rolldownOptions: {
      output: {
        // Libraries change less often than the app, so they stay cached between releases.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/ },
            { name: 'motion', test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/ },
            { name: 'radix', test: /node_modules[\\/](@radix-ui|@floating-ui|aria-hidden|react-remove-scroll)/ },
            { name: 'query', test: /node_modules[\\/]@tanstack[\\/]/ },
            { name: 'mock', test: /src[\\/]mock[\\/]/ },
          ],
        },
      },
    },
  },
}));
