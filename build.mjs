import { build } from 'esbuild'; import fs from 'node:fs';
fs.rmSync('dist', { recursive: true, force: true }); fs.mkdirSync('dist/client', { recursive: true });
const o = { bundle: true, minify: true, legalComments: 'none', logLevel: 'warning', loader: { '.svg': 'text', '.woff2': 'file', '.woff': 'empty' } };
await build({ ...o, entryPoints: ['client/main.js'], outdir: 'dist/client', format: 'esm', target: 'es2022', assetNames: '[name]' });
await build({ ...o, entryPoints: ['server/main.js'], outfile: 'dist/server.cjs', platform: 'node', format: 'cjs', external: ['bufferutil', 'utf-8-validate'] });
await build({ ...o, entryPoints: ['app/main.js'], outfile: 'dist/app.cjs', platform: 'node', format: 'cjs', external: ['electron', 'bufferutil', 'utf-8-validate'] });
fs.cpSync('client/pack', 'dist/client/pack', { recursive: true });
fs.copyFileSync('client/index.html', 'dist/client/index.html');
