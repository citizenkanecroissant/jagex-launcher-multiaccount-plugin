// Writes a copy of the launcher's page in which every short name is another one, as Jagex's build tool can do
// with each new version. The rules must fit that copy too.
// Usage: node --expose-internals rename-page.js <folder of dumpLauncher> <output file>
const fs = require('fs');
const path = require('path');
const { parse, visit } = require('./names.js');

const [dump, out] = process.argv.slice(2);
const assets = path.join(dump, 'assets');
const page = fs.readdirSync(assets).filter(f => /^index-.*\.js$/.test(f)).map(f => path.join(assets, f))
  .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
const js = fs.readFileSync(page, 'utf8');

const { declared, references } = visit(parse(js));
const short = name => name.length <= 4 && declared.has(name);
const edits = references.filter(r => short(r.name) && !r.free)
  .map(r => ({ start: r.start, end: r.end, text: (r.shorthand ? r.name + ':' : '') + r.name + 'Q' }))
  .sort((a, b) => a.start - b.start);
let result = '';
let at = 0;
for (const e of edits) {
  if (e.start < at) continue;
  result += js.slice(at, e.start) + e.text;
  at = e.end;
}
result += js.slice(at);
parse(result);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, result);
console.log('renamed ' + edits.length + ' places');
if (edits.length < 1000) throw new Error('too few names were changed for a useful test');
