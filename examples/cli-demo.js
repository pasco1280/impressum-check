#!/usr/bin/env node
// impressum-check CLI — audit a live Impressum or a local HTML file.
//
// Usage:
//   node examples/cli-demo.js https://wrlz.ai/impressum.html
//   cat saved.html | node examples/cli-demo.js
//   node examples/cli-demo.js --journalistic https://blog.example.de/impressum/
//
// Exit codes: 0 = compliant, 2 = errors present, 1 = fetch/runtime failure.

import { fetchAndCheck, checkImpressum } from '../index.js';

const args = process.argv.slice(2);
const opts = {
  isEcommerce: true,
  isJournalistic: args.includes('--journalistic'),
  isReglementiert: args.includes('--reglementiert'),
  isZulassungspflichtig: args.includes('--zulassungspflichtig'),
};
const url = args.find(a => /^https?:\/\//.test(a));

const render = (r) => {
  const line = '─'.repeat(60);
  console.log(line);
  console.log(`Impressum-Check  ${r.url || '(stdin)'}`);
  console.log(line);
  console.log(`compliant: ${r.compliant ? 'YES ✓' : 'NO ✗'}`);
  console.log(`detected : ${JSON.stringify(r.detected, null, 2).replace(/\n/g, '\n           ')}`);
  console.log();
  if (r.errors.length) {
    console.log('ERRORS:');
    for (const e of r.errors) console.log(`  ✗ [${e.code}] ${e.message}\n      → ${e.basis}`);
    console.log();
  }
  if (r.warnings.length) {
    console.log('WARNINGS:');
    for (const w of r.warnings) console.log(`  ⚠ [${w.code}] ${w.message}\n      → ${w.basis}`);
    console.log();
  }
  if (r.info.length) {
    console.log('INFO:');
    for (const i of r.info) console.log(`  · [${i.code}] ${i.message}`);
    console.log();
  }
  process.exit(r.compliant ? 0 : 2);
};

try {
  if (url) {
    render(await fetchAndCheck(url, opts));
  } else {
    let buf = '';
    process.stdin.on('data', (c) => (buf += c));
    process.stdin.on('end', () => render(checkImpressum(buf, opts)));
  }
} catch (err) {
  console.error('impressum-check failed:', err.message);
  process.exit(1);
}
