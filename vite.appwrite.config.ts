import path from 'node:path';
import { defineConfig } from 'vite';

/** Builds the Appwrite function into one file with everything in it, and the setup script beside it. */
export default defineConfig(({ mode }) => {
  const isFunction = mode === 'function';
  return {
    resolve: { alias: { '@': path.resolve(import.meta.dirname, '.') } },
    publicDir: false,
    ssr: { noExternal: isFunction ? true : undefined },
    build: {
      ssr: isFunction ? 'appwrite/main.ts' : 'appwrite/setup.ts',
      outDir: isFunction ? 'dist-appwrite/function' : 'dist-appwrite',
      emptyOutDir: isFunction,
      target: 'node22',
      rolldownOptions: { output: { entryFileNames: isFunction ? 'main.mjs' : 'setup.mjs', codeSplitting: false } },
    },
  };
});
