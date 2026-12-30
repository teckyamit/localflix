import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron'
import renderer from 'vite-plugin-electron-renderer'
import path from 'path'

/**
 * Determines whether a given import ID should be treated as external
 * (loaded from node_modules at runtime) vs bundled into the output.
 */
function isExternal(id: string): boolean {
  if (
    id.startsWith('.') ||
    id.startsWith('/') ||
    id.startsWith('\\') ||
    id.startsWith('@/') ||
    id.startsWith('@shared')
  ) {
    return false;
  }
  if (id === 'electron' || id.startsWith('node:')) return true;
  if (id.includes('node_modules')) return true;
  if (id.startsWith('.prisma/') || id.startsWith('@prisma/')) return true;
  if (!id.startsWith('.') && !id.startsWith('/') && !id.includes(':')) return true;

  return false;
}

export default defineConfig({
  base: './',
  define: { __REAL_LIBRARY_PREVIEW__: JSON.stringify(process.env.LOCALFLIX_REAL_PREVIEW_BUILD === '1') },
  plugins: [
    react(),
    ...(!process.env.VITEST ? [
      electron([
        {
          entry: path.resolve(__dirname, 'src/main/main.ts'),
          vite: {
            define: { __REAL_LIBRARY_PREVIEW__: JSON.stringify(process.env.LOCALFLIX_REAL_PREVIEW_BUILD === '1') },
            build: {
              outDir: path.resolve(__dirname, 'dist-electron'),
              minify: false,
              emptyOutDir: false,
              rollupOptions: {
                external: isExternal,
              }
            }
          }
        },
        {
          entry: path.resolve(__dirname, 'src/main/preload.ts'),
          vite: {
            build: {
              outDir: path.resolve(__dirname, 'dist-electron'),
              minify: false,
              emptyOutDir: false,
              rollupOptions: {
                external: isExternal,
              }
            }
          }
        },
        {
          entry: path.resolve(__dirname, 'src/main/workers/metadata.worker.ts'),
          vite: {
            build: {
              outDir: path.resolve(__dirname, 'dist-electron'),
              minify: false,
              emptyOutDir: false,
              rollupOptions: {
                external: isExternal,
              }
            }
          }
        }
      ]),
      renderer()
    ] : [])
  ],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, './src/shared'),
      '@': path.resolve(__dirname, './src/renderer/src')
    }
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    minify: true,
    emptyOutDir: true,
  },
  esbuild:{pure:['console.log','console.info']},
  server: {
    host: '127.0.0.1',
    port: 5175,
    strictPort: true
  }
})
