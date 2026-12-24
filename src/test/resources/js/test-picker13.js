// Tests doSwitch in spa/mca-picker.js: which game session is saved when switching to another account.
const fs = require('fs');
const print = console.log;
console.log = (...args) => {
  if (args.includes('FAIL')) process.exitCode = 1;
  print(...args);
};
const patched = fs.readFileSync('target/mcatest/index-patched.js', 'utf8');
const start = patched.indexOf('/*mca-picker2*/') >= 0
  ? patched.indexOf('/*mca-picker2*/')
  : patched.indexOf('/*mca-picker*/');
const end = patched.indexOf('})();', start) + 5;
const pickerSrc = patched.slice(start, end);
console.log('picker extracted:', pickerSrc.length, 'chars');

// A minimal browser
const store = {};
global.window = {
  localStorage: { getItem: k => store[k] ?? null, setItem: (k,v) => { store[k] = String(v); } },
  __mca: null,
  location: { reload: () => { global.__reloaded = true; } },
};
global.document = {
  createElement: () => ({ style:{}, appendChild(){}, onclick:null, textContent:'' }),
  body: { appendChild(){}, removeChild(){} },
};
global.alert = () => {};
global.confirm = () => true;

// Two accounts; only 'sess-good' is a working session
const credA = { idToken: 'x.' + Buffer.from(JSON.stringify({sub:'acct-A'})).toString('base64url') + '.y', refreshToken: 'ra' };
const credB = { idToken: 'x.' + Buffer.from(JSON.stringify({sub:'acct-B'})).toString('base64url') + '.y', refreshToken: 'rb' };
let savedStore = null;
global.window.__mca = {
  Xe: { environment: 'production' },
  getState: () => ({ accounts: { jagexAccount: { accountId: 'acct-A' } } }),
  cz: async () => ({ credentialsList: [credA, credB], gameSessionId: 'sess-old' }),
  LUe: async (env, s) => { savedStore = JSON.parse(JSON.stringify({list: s.credentialsList.map(c=>c.refreshToken), sess: s.gameSessionId})); },
  fJe: async () => {},
  dispatch: async () => {},
  HI: () => ({}),
  iI: () => ({}),
  FYe: async (sid) => { if (sid !== 'sess-good') throw new Error('Game session id was invalid'); },
};

eval(patched.slice(patched.indexOf('(M=>{\n  let last='), patched.indexOf('/*mca-bridge*/'))); // M.change
// doSwitch is private to the picker
eval(pickerSrc.replace(/\}\)\(\);\s*$/, 'window.__mcaTest=doSwitch;})();'));

(async () => {
  const m = global.window.__mcaPicker;
  console.log('picker function exists:', typeof m === 'function');

  const doSwitch = window.__mcaTest;

  // 1: no remembered session
  store['mca.sessions'] = JSON.stringify({});
  await doSwitch('acct-B');
  await new Promise(r => setTimeout(r, 10));
  console.log('Case1 (no cache): saved sess =', savedStore && savedStore.sess, savedStore && savedStore.sess === null ? 'PASS' : 'FAIL');
  console.log('Case1 order:', savedStore && savedStore.list, savedStore && savedStore.list[0] === 'rb' ? 'PASS' : 'FAIL');

  // 2: a remembered session that works
  store['mca.sessions'] = JSON.stringify({ 'acct-B': { sessionId: 'sess-good', savedAt: Date.now() } });
  savedStore = null;
  await doSwitch('acct-B');
  await new Promise(r => setTimeout(r, 10));
  console.log('Case2 (valid cache): saved sess =', savedStore && savedStore.sess, savedStore && savedStore.sess === 'sess-good' ? 'PASS' : 'FAIL');

  // 3: a remembered session that does not
  store['mca.sessions'] = JSON.stringify({ 'acct-B': { sessionId: 'sess-stale', savedAt: Date.now() } });
  savedStore = null;
  await doSwitch('acct-B');
  await new Promise(r => setTimeout(r, 10));
  console.log('Case3 (stale cache): saved sess =', savedStore && savedStore.sess, savedStore && savedStore.sess === null ? 'PASS' : 'FAIL');

  // 4: the remembered sessions cannot be read
  store['mca.sessions'] = '{{{not json';
  savedStore = null;
  await doSwitch('acct-B');
  await new Promise(r => setTimeout(r, 10));
  console.log('Case4 (corrupt cache): saved sess =', savedStore && savedStore.sess, savedStore && savedStore.sess === null ? 'PASS' : 'FAIL');
})().then(() => {
  // The picker starts timers, which would keep Node running.
  process.exit(process.exitCode || 0);
}, (error) => {
  console.error(error);
  process.exit(1);
});
