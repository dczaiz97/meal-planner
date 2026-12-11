#!/usr/bin/env node
'use strict';
// Assembles src/shell.html + src/style.css + src/*.js into one index.html.
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'index.html');
const JS_ORDER = [
  'constants.js', 'seed.js', 'util.js', 'units.js', 'engine.js', 'store.js', 'tests.js',
  'ui-common.js', 'ui-recipes.js', 'ui-planner.js', 'ui-grocery.js', 'ui-pantry.js',
  'ui-settings.js', 'boot.js'
];

function check(html) {
  const problems = [];
  if (/\/\*__(CSS|JS)__\*\//.test(html)) problems.push('unresolved /*__CSS__*/ or /*__JS__*/ placeholder');
  const closes = (html.match(/<\/script>/gi) || []).length;
  if (closes !== 2) problems.push('expected exactly 2 </script> tags, found ' + closes);
  return problems;
}

if (process.argv.includes('--check')) {
  if (!fs.existsSync(OUT)) { console.error('index.html not found; run node build.js first'); process.exit(1); }
  const problems = check(fs.readFileSync(OUT, 'utf8'));
  if (problems.length) { problems.forEach(p => console.error('FAIL: ' + p)); process.exit(1); }
  console.log('OK: index.html has no unresolved placeholders');
  process.exit(0);
}

const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
let shell = read('shell.html');
const css = read('style.css');
const included = [], skipped = [];
const js = JS_ORDER.map(f => {
  if (!fs.existsSync(path.join(SRC, f))) { skipped.push(f); return ''; }
  included.push(f);
  return '/* ===== ' + f + ' ===== */\n' + read(f).replace(/<\/script/gi, '<\\/script');
}).filter(Boolean).join('\n\n');

// Use function replacers so "$&" etc. in code are not interpreted.
const html = shell
  .replace('/*__CSS__*/', () => css.replace(/<\/style/gi, '<\\/style'))
  .replace('/*__JS__*/', () => js);

const problems = check(html);
if (problems.length) { problems.forEach(p => console.error('FAIL: ' + p)); process.exit(1); }
fs.writeFileSync(OUT, html);
console.log('Included: style.css, ' + (included.join(', ') || '(no js)'));
if (skipped.length) console.log('Skipped (missing): ' + skipped.join(', '));
console.log('Wrote index.html (' + Math.round(Buffer.byteLength(html) / 1024) + ' KB)');
