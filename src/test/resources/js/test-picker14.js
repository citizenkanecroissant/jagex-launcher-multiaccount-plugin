// Tests refreshAllAndNames in spa/mca-picker.js, which runs when the launcher starts:
// 1. it leaves the active account to the launcher
// 2. it refreshes the other account
// 3. it saves the new token, and each account once
// 4. it tries again when the accounts were not loaded yet
// 5, 6. it puts back a remembered game session
const fs = require('fs');
const patched = fs.readFileSync('target/mcatest/index-patched.js', 'utf8');
const start = patched.indexOf('/*mca-picker2*/') >= 0
  ? patched.indexOf('/*mca-picker2*/')
  : patched.indexOf('/*mca-picker*/');
const end = patched.indexOf('})();', start) + 5;
const pickerSrc = patched.slice(start, end);
console.log('picker extracted:', pickerSrc.length, 'chars');

function cred(sub, rt) {
  return { idToken: 'x.' + Buffer.from(JSON.stringify({ sub: sub })).toString('base64url') + '.y', refreshToken: rt };
}
const credA = cred('A-account', 'ra');   // ACTIVE
const credB = cred('B-account', 'rb');   // inactive -> must be refreshed

// A minimal browser
const lsStore = { 'mca.sessions': JSON.stringify({ 'A-account': { sessionId: 'sess-good', savedAt: Date.now() } }) };
const elStub = () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, innerHTML: '', textContent: '', className: '' });
global.window = {
  localStorage: { getItem: k => lsStore[k] ?? null, setItem: (k, v) => { lsStore[k] = String(v); } },
  __mca: null,
  location: { reload: () => {} },
};
global.document = {
  getElementById: () => null,
  querySelector: () => null,
  head: { appendChild() {} },
  body: { appendChild() {}, removeChild() {} },
  createElement: elStub,
};
global.alert = () => {};
global.confirm = () => true;

// The first read finds no accounts; later ones do, without a game session
let czCalls = 0;
const saveCalls = [];
const logs = [];
const realLog = console.log;
console.log = (...a) => { logs.push(a.join(' ')); realLog(...a); };
global.window.__mca = {
  Xe: { environment: 'production' },
  getState: () => ({
    accounts: { jagexAccount: { accountId: 'A-account' } },
    auth: { openIdConfig: { clientId: 'mock' } },
  }),
  cz: async () => {
    czCalls++;
    if (czCalls === 1) return { credentialsList: [], gameSessionId: null };  // race: not loaded yet
    return { credentialsList: [credA, credB], gameSessionId: null };          // null session -> recovery probes
  },
  qB: async (c) => ({ idToken: c.idToken, refreshToken: 'rot-' + c.refreshToken }),
  IYe: async (id) => ({ displayName: 'Name-' + id, suffix: '#9' }),
  LUe: async (env, s) => { saveCalls.push({ list: s.credentialsList.map(c => c.refreshToken), sess: s.gameSessionId }); },
  FYe: async (sid) => { if (sid !== 'sess-good') throw new Error('Game session id was invalid'); },
  dispatch: async () => {},
  iI: (a) => ({ type: 'iI', a }),
  uG: (a) => ({ type: 'uG', a }),
};

eval(patched.slice(patched.indexOf('(M=>{\n  let last='), patched.indexOf('/*mca-bridge*/'))); // M.change
eval(pickerSrc);

function check(name, cond, extra) {
  realLog(name + ': ' + (cond ? 'PASS' : 'FAIL') + (extra !== undefined ? '  [' + extra + ']' : ''));
  if (!cond) process.exitCode = 1;
}

// The picker polls every second: the first time it finds nothing, the second time it does its work.
setTimeout(() => {
  const has = (s) => logs.some(l => l.indexOf(s) >= 0);
  check('T0 the log has no whole account id', !has('A-account') && !has('B-account'));
  check('T1 skip-active A-account', has('[mca] skip active A-ac ('));
  check('T2 refreshed B-account (chain survived)', has('[mca] refreshed B-ac rotated=true'));
  // The rule mca-charguard calls this.
  window.__mca.charFetch('session-of-A', [{ accountId: 'character-1' }]);
  check('T0b nor a whole character or session id', !has('character-1') && !has('session-of-A') && has('first=char'));
  const s1 = saveCalls[0];
  check('T3 no duplicate cred + rotated token', s1 && s1.list.length === 2 && s1.list.indexOf('rot-rb') >= 0 && s1.list.indexOf('ra') >= 0,
    s1 ? JSON.stringify(s1.list) : 'no save');
  check('T4 empty first read retried', czCalls >= 2, 'czCalls=' + czCalls);
  check('T5 recovery probed cached session', has('[mca] recovery: cached session for A-ac: yes') && has('[mca] recovery: cached session VALID -> restoring'));
  const s2 = saveCalls[saveCalls.length - 1];
  check('T6 session restored via merge-save', s2 && s2.sess === 'sess-good' && s2.list.length === 2,
    s2 ? JSON.stringify(s2) : 'no save');
  process.exit(process.exitCode || 0);
}, 3200);
