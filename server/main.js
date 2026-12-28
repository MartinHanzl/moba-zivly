import path from 'node:path';
import { startServer, addresses } from './server.js';
const port = +process.env.PORT || 7777;
startServer({ port, dir: path.join(__dirname, 'client') }).then(s => {
  console.log(`\nŽivly běží.\n  Na tomhle počítači: http://localhost:${s.port}`);
  for (const a of addresses()) console.log(`  Pro ostatní v síti:  http://${a}:${s.port}`);
  console.log('\nUkončíš klávesami Ctrl+C.');
}, e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} už něco používá. Zkus: PORT=8000 npm start` : e); process.exit(1); });
