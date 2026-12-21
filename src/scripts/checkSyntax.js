import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function collectJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'data' || entry.name === 'logs') continue;
      collectJsFiles(full, out);
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
      out.push(full);
    }
  }
  return out;
}

const files = [
  ...collectJsFiles(path.resolve('src')),
  ...(fs.existsSync('tests') ? collectJsFiles(path.resolve('tests')) : []),
];

let failed = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    failed++;
    console.error(`❌ Erro de sintaxe em ${file}:\n${err.stderr?.toString() || err.message}`);
  }
}

if (failed > 0) {
  console.error(`\nFalha: ${failed} arquivo(s) com erro de sintaxe.`);
  process.exit(1);
}
console.log(`✅ Sintaxe validada em ${files.length} arquivo(s) JavaScript!`);
