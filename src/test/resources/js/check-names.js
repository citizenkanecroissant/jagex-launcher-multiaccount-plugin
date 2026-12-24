// Fails when a patched page uses a name that does not exist. The launcher would only notice that when the code runs.
// Usage: node --expose-internals check-names.js <page> <patched page>
const fs = require('fs');
const { parse, visit } = require('./names.js');

const free = file => new Set(visit(parse(fs.readFileSync(file, 'utf8'))).references.filter(r => r.free).map(r => r.name));
const [before, after] = process.argv.slice(2).map(free);
const added = [...after].filter(name => !before.has(name) && !(name in globalThis)
  && !['window', 'document', 'location', 'localStorage', 'alert'].includes(name));
if (added.length) {
  console.error('FAIL: the rules use names that do not exist in this page: ' + added.join(', '));
  process.exit(1);
}
console.log('PASS: every name that the rules use exists');
