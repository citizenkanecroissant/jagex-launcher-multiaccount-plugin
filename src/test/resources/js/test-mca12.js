// Tests spa/mca12-hook.js: it remembers a new game session, and starts the game again if that was waiting for it.
const store = {}; // fake localStorage
global.window = { localStorage: {
  getItem: k => store[k] ?? null,
  setItem: (k, v) => { store[k] = String(v); }
}};

// Stand-ins for the launcher's functions
let stateData = { accounts: { jagexAccount: null }, game: {} };
const state = { getState: () => stateData };
const Or = s => s.accounts.jagexAccount;
let ioResult = null, zvResult = {}, cpResult = 'chan', rvCalls = [];
const Io = () => ioResult;
const zv = () => zvResult;
const cp = () => cpResult;
const rv = (...a) => rvCalls.push(a);
const Pe = { LAUNCHING: 'LAUNCHING' };
const Bz = 2000;
let timeouts = [];
global.setTimeout = (fn, ms) => { timeouts.push({fn, ms}); return timeouts.length; };

// Take the hook out of the patched page. It is an expression that uses e (the store), t (the new session)
// and n (the old one).
const fs = require('fs');
const print = console.log;
console.log = (...args) => {
  if (args.includes('FAIL')) process.exitCode = 1;
  print(...args);
};
const patched = fs.readFileSync('target/mcatest/index-patched.js', 'utf8');
const end = patched.indexOf('/*mca12*/');
const start = patched.lastIndexOf('((e,t,n)=>{try{var r=', end);
const hook = patched.slice(start, end);
// The launcher's short names in it are different in every version.
const id = '([\\w$]+)';
const names = hook.match(new RegExp('var r=' + id + '\\(e\\.getState\\(\\)\\);if\\(r&&r\\.accountId\\)[^]*'
  + 'var r2=' + id + '\\(e\\.getState\\(\\)\\);if\\(r2&&r2\\.status===' + id + '\\.LAUNCHING[^]*'
  + 'var o2=' + id + '\\(e\\.getState\\(\\)\\),i2=' + id + '\\([^]*setTimeout\\(function\\(\\)\\{'
  + id + '\\(r2\\.gameId,[^]*\\},' + id + '\\)'));
console.log('Hook found:', start > 0 && end > start && names ? 'PASS' : 'FAIL');
if (!names) process.exit(1);
const fn = new Function('e', 't', 'n', ...names.slice(1), 'window', 'setTimeout', hook);

function runOHe(e, t, n) {
  fn(e, t, n, Or, Io, Pe, zv, cp, rv, Bz, global.window, global.setTimeout);
}

// 1: a new session is remembered
stateData.accounts.jagexAccount = { accountId: 'acct-A', gameSessionId: 'old-sess' };
ioResult = { status: 'PLAYABLE', gameId: 'osrs' }; // not launching
runOHe(state, 'new-sess', 'old-sess');
console.log('T1 cache written:', store['mca.sessions']);
console.log('T1 no retrigger (old session non-null):', rvCalls.length === 0 ? 'PASS' : 'FAIL');

// 2: there was no session and the game is starting: start it again
rvCalls = []; timeouts = [];
stateData.accounts.jagexAccount = { accountId: 'acct-B', gameSessionId: null };
ioResult = { status: 'LAUNCHING', gameId: 'osrs', updateAvailable: false };
runOHe(state, 'sess-B', null);
console.log('T2 cache updated:', store['mca.sessions']);
console.log('T2 retrigger scheduled:', timeouts.length === 1 ? 'PASS' : 'FAIL');
if (timeouts.length === 1) {
  timeouts[0].fn();
  const c = rvCalls[0];
  console.log('T2 rv args: gameId=' + c[0], 'state.gameId=' + (c[1] && c[1].gameId),
    'updateOnly=' + (c[2] && c[2].updateOnly), 'accountId=' + c[5]);
  console.log('T2 rv gameId correct:', c[0] === 'osrs' ? 'PASS' : 'FAIL');
  console.log('T2 rv accountId correct:', c[5] === 'acct-B' ? 'PASS' : 'FAIL');
}

// 3: there was no session and no game is starting: only remember the session
rvCalls = []; timeouts = [];
stateData.accounts.jagexAccount = { accountId: 'acct-C', gameSessionId: null };
ioResult = { status: 'PLAYABLE', gameId: 'osrs' };
runOHe(state, 'sess-C', null);
console.log('T3 cache written:', store['mca.sessions']);
console.log('T3 no retrigger (not LAUNCHING):', rvCalls.length === 0 && timeouts.length === 0 ? 'PASS' : 'FAIL');

// 4: no account: nothing is remembered
delete store['mca.sessions'];
stateData.accounts.jagexAccount = null;
runOHe(state, 'sess-X', null);
console.log('T4 no cache without account:', store['mca.sessions'] === undefined ? 'PASS' : 'FAIL');

// The picker starts timers, which would keep Node running.
process.exit(process.exitCode || 0);
