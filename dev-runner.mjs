import { spawn } from 'child_process';
import esbuild from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';
import waitOn from 'wait-on';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function start() {
  console.log('Building Electron main & preload...');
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
    sourcemap: 'inline',
  });

  console.log('Starting Vite dev server...');
  const vite = spawn('npx', ['vite', '--port', '5173'], {
    shell: true,
    stdio: 'inherit',
  });

  await waitOn({
    resources: ['http://localhost:5173'],
    timeout: 30000,
  });

  console.log('Vite is ready! Spawning Electron process...');
  const electron = spawn('npx', ['electron', 'dist-electron/main.js'], {
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, VITE_DEV_SERVER_URL: 'http://localhost:5173' },
  });

  electron.on('close', () => {
    vite.kill();
    process.exit();
  });
}

start().catch((err) => {
  console.error('Dev runner failed:', err);
  process.exit(1);
});
