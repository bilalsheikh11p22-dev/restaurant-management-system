// Builds the three Vite apps into ./dist:  website -> /,  management-app -> /admin,  qr-app -> /qr
import { execSync } from 'node:child_process';
import { rmSync, mkdirSync, cpSync } from 'node:fs';

const run = (cmd, cwd, env = {}) => execSync(cmd, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });

const apps = [
  { dir: 'website-app', base: '/', out: 'dist' },
  { dir: 'management-app', base: '/admin/', out: 'dist/admin' },
  { dir: 'qr-app', base: '/qr/', out: 'dist/qr' }
];

for (const a of apps) {
  console.log(`\n=== Building ${a.dir} (base ${a.base}) ===`);
  run('npm install --include=dev --no-audit --no-fund', a.dir);
  // Same-origin API: VITE_API_URL stays empty so the apps call /api on their own domain.
  run('npm run build', a.dir, { VITE_BASE: a.base, VITE_API_URL: '' });
  mkdirSync(a.out, { recursive: true });
  cpSync(`${a.dir}/dist`, a.out, { recursive: true });
}
