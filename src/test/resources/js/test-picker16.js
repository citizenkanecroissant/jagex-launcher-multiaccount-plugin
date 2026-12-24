// Tests which characters spa/mca-picker.js lets through (charOk):
// 1. those of the pinned session, whatever the launcher's state says
// 2. the rule mca-charguard asks charOk
// 3. after 30 seconds the pin no longer counts
// 4. without a pin the current session counts, or anything if there is none
const fs = require('fs');
const patched = fs.readFileSync('target/mcatest/index-patched.js', 'utf8');
const start = patched.indexOf('/*mca-picker2*/') >= 0
  ? patched.indexOf('/*mca-picker2*/')
  : patched.indexOf('/*mca-picker*/');
const end = patched.indexOf('})();', start) + 5;
const pickerSrc = patched.slice(start, end);
console.log('picker extracted:', pickerSrc.length, 'chars');

function check(name, cond, extra) {
  console.log(name + ': ' + (cond ? 'PASS' : 'FAIL') + (extra !== undefined ? '  [' + extra + ']' : ''));
  if (!cond) process.exitCode = 1;
}

// 2
const gi = patched.indexOf('/*mca-charguard*/');
const guardSite = patched.slice(gi - 400, gi + 20);
check('T2 guard is charOk(session,chars)-keyed, no curSid',
  /window\.__mca\.charOk\([\w$]+,[\w$]+\)\)&&[\w$]+\([\w$]+\(\{characters:/.test(guardSite)
  && !/curSid\(\)/.test(guardSite),
  guardSite.slice(guardSite.indexOf('const ') >= 0 ? guardSite.indexOf('const ') : 0, guardSite.indexOf('/*mca-charguard*/')).slice(0, 120));

// A minimal browser
function cred(sub, rt) {
  return { idToken: 'x.' + Buffer.from(JSON.stringify({ sub: sub })).toString('base64url') + '.y', refreshToken: rt };
}
const credA = cred('acct-A', 'ra');
const credB = cred('acct-B', 'rb');

// Changed by the test, as the launcher does
let redux = {
  accounts: { jagexAccount: { accountId: 'acct-A', accountName: { displayName: 'Name-acct-A', suffix: '9' } } },
  auth: { openIdConfig: { clientId: 'mock' } },
};
let store = { credentialsList: [credA, credB], gameSessionId: 'sess-A' };
const logs = [];
global.window = {
  localStorage: { getItem: () => null, setItem: () => {} },
  __mca: {
    Xe: { environment: 'production' },
    getState: () => redux,
    cz: async () => store,
    qB: async (c) => c,               // no rotation needed for this test
    IYe: async (id) => ({ displayName: 'Name-' + id, suffix: '9' }),
    LUe: async () => {},
    dispatch: async () => {},
    FYe: async () => { throw new Error('no session'); },
  },
  location: { href: 'file:///test' },
};
global.document = {
  getElementById: () => null,
  querySelector: () => null,          // no clients-select -> renderAccountSelect bails early
  head: { appendChild() {} },
  body: { appendChild() {} },
  createElement: () => ({ style: {}, children: [], setAttribute() {}, appendChild() {} }),
};
global.alert = () => {};

// pinSession is private to the picker, so add a way to call it. This can run once: the picker ignores a
// second start.
const probeSrc = pickerSrc.replace(/\}\)\(\);\s*$/, `
  window.__mcaTest = {
    pin: function(sid){ pinSession(sid); },
    clearPin: function(){ PINNED_SESS=null; },
    charOk: M.charOk,
  };
})();`);
eval(patched.slice(patched.indexOf('(M=>{\n  let last='), patched.indexOf('/*mca-bridge*/'))); // M.change
eval(probeSrc);

const M = global.window.__mca;
check('picker loaded with charOk bridge', typeof M.charOk === 'function');
const T = global.window.__mcaTest;

// 1: the launcher loses the session for a moment
T.pin('sess-B');
redux.accounts.jagexAccount = { accountId: 'acct-A', gameSessionId: 'sess-A', accountName: null };
check('T1a charOk accepts pinned session while the state still has the old one', T.charOk('sess-B') === true, T.charOk('sess-B'));
check('T1b charOk rejects the OLD session during the gap', T.charOk('sess-A') === false, T.charOk('sess-A'));
redux.accounts.jagexAccount = null;   // no account for a moment
check('T1c charOk still accepts pinned session when state is null', T.charOk('sess-B') === true, T.charOk('sess-B'));
check('T1d charOk rejects another session when state is null', T.charOk('sess-X') === false, T.charOk('sess-X'));

// 3
T.pin('sess-B');
const realNow = Date.now;
Date.now = () => realNow() + 31000;   // simulate >30s
redux.accounts.jagexAccount = { accountId: 'acct-A', gameSessionId: 'sess-A', accountName: null };
check('T3 pin expires, charOk follows state', T.charOk('sess-A') === true && T.charOk('sess-B') === false,
  T.charOk('sess-A') + '/' + T.charOk('sess-B'));
Date.now = realNow;

// 4
T.clearPin();
redux.accounts.jagexAccount = { accountId: 'acct-A', gameSessionId: 'sess-A', accountName: null };
check('T4a unpinned: state session accepted', T.charOk('sess-A') === true, T.charOk('sess-A'));
check('T4b unpinned: other session rejected', T.charOk('sess-B') === false, T.charOk('sess-B'));
redux.accounts.jagexAccount = null;   // no account
check('T4c unpinned + null session tolerated (allow)', T.charOk('sess-A') === true, T.charOk('sess-A'));

// The picker starts timers, which would keep Node running.
process.exit(process.exitCode || 0);
