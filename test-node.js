// Headless test runner: concatenates src files in build order and runs TESTS.run().
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const order = ['constants', 'seed', 'util', 'units', 'engine', 'tests'];
const code = order
  .map(n => fs.readFileSync(path.join(__dirname, 'src', n + '.js'), 'utf8'))
  .join('\n;\n') + '\n;TESTS.run();';

let results;
try {
  results = vm.runInNewContext(code, { console }, { filename: 'bundle.js' });
} catch (e) {
  console.error('Bundle failed to run:', e && e.stack || e);
  process.exit(2);
}

let failed = 0;
for (const r of results) {
  if (r.pass) console.log('  ok   ' + r.name);
  else { failed++; console.log('  FAIL ' + r.name + '\n         ' + r.error); }
}
console.log('\n' + (results.length - failed) + '/' + results.length + ' tests passed');
process.exit(failed ? 1 : 0);
