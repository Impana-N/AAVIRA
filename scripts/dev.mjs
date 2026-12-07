/**
 * Runs the API server and the Vite dev server together for local development.
 * Production uses a single Express process that serves the built SPA.
 */
import { spawn } from 'node:child_process';

const children = [];

function run(name, command, args) {
  const child = spawn(command, args, { stdio: 'inherit', env: { ...process.env, FORCE_COLOR: '1' } });
  child.on('exit', (code) => {
    console.log(`[dev] ${name} exited with code ${code}`);
    for (const c of children) if (c !== child) c.kill('SIGTERM');
    process.exit(code ?? 0);
  });
  children.push(child);
}

run('api', 'npx', ['tsx', 'watch', 'server/index.ts']);
run('web', 'npx', ['vite']);

process.on('SIGINT', () => {
  for (const c of children) c.kill('SIGTERM');
  process.exit(0);
});
