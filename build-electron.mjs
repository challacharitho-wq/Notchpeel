import esbuild from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function buildElectron() {
  await esbuild.build({
    entryPoints: [
      path.resolve(__dirname, 'electron/main.ts'),
      path.resolve(__dirname, 'electron/preload.ts'),
    ],
    outdir: path.resolve(__dirname, 'dist-electron'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    external: ['electron'],
    format: 'cjs',
    sourcemap: true,
  });
  console.log('✓ Electron main and preload built successfully');
}

buildElectron().catch((err) => {
  console.error(err);
  process.exit(1);
});
