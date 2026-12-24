// Tests switching with the launcher's way of saving: first a new key, then the file, and a read in between deletes both.
// 1. drawing the list and quick switches never read during a save
// 2. no refresh token is used twice, and a new one is saved at once
// 3. cancelling the sign-in leaves nothing of the previous account, and clicking again tries again
// 4. without a connection nothing changes
// 5. only the last of two switches counts
// 6. the sign-in: both steps, another account, and the time limit
const fs = require('fs');
const patched = fs.readFileSync('target/mcatest/index-patched.js', 'utf8');
const realLog = console.log;
console.log = () => {};
function check(name, ok, extra) {
  realLog(name + ': ' + (ok ? 'PASS' : 'FAIL') + (ok ? '' : '  [' + JSON.stringify(extra) + ']'));
  if (!ok) process.exitCode = 1;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async what => { for (let i = 0; i < 200 && !what(); i++) await wait(10); return what(); };
const copy = o => JSON.parse(JSON.stringify(o));
const cred = (sub, rt, exp) => ({ idToken: 'x.' + Buffer.from(JSON.stringify({ sub })).toString('base64url') + '.y',
  refreshToken: rt, accessToken: 'at', accessTokenExpiry: exp });
const idOf = c => JSON.parse(Buffer.from(c.idToken.split('.')[1], 'base64url')).sub;

// The credentials file, and its key in Windows
let key = 0, file = null, erased = 0;
const load = async () => {
  const k = key;
  await wait(2);
  if (!file) return null;
  if (file.key !== k) { file = null; erased++; return null; }
  return copy(file.store);
};
const save = async (env, store) => { const k = ++key; await wait(3); file = { key: k, store: copy(store) }; };

const ls = {};
let popups = [];
const popup = () => { const w = { closed: false, document: { write() {} }, focus() {}, urls: [],
  close() { this.closed = true; }, location: { replace(u) { w.urls.push(u); }, set href(u) { w.urls.push(u); } } }; popups.push(w); return w; };
global.window = { localStorage: { getItem: k => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); } }, open: popup };
global.document = undefined;
const alerts = [];
global.alert = m => alerts.push(m);

let state, status, used, twice, expired, check5;
const account = () => state.accounts.jagexAccount;
const setAccount = ja => {
  const old = account();
  state.accounts.jagexAccount = ja;
  // What the launcher does after a change; see the rules mca8 and mca12.
  if (ja.credentials !== old?.credentials) saver(ja.credentials, null);
  if (ja.gameSessionId && ja.gameSessionId !== old?.gameSessionId) {
    window.__mcaSess.set(ja.accountId, { sessionId: ja.gameSessionId });
    saver(null, ja.gameSessionId);
  }
};
const M = window.__mca = {
  Xe: { environment: 'p' }, cz: load, LUe: save, getState: () => state,
  dispatch: a => { if (typeof a === 'function') a(); else if (a.type === 'accounts/receivedCharacters') state.accounts.runeScapeAccountIds = a.payload.characters; },
  HI: (c, id) => () => setAccount({ gameSessionId: null, ...account(), accountId: id, credentials: c }),
  iI: ({ sessionId }) => () => setAccount({ ...account(), gameSessionId: sessionId }),
  uG: () => () => {}, IYe: async id => ({ displayName: id, suffix: '1' }), FYe: sid => check5(sid),
  qB: async c => {
    if (!expired.has(c.refreshToken)) return c;
    if (used.has(c.refreshToken)) twice.push(c.refreshToken);
    used.add(c.refreshToken);
    await wait(15);
    return { ...c, refreshToken: c.refreshToken + '+' };
  },
  charCache: { clear() {} }, vB: () => status, AM: '', LT: '',
  Ch: { STARTING: 1, POPUP_OPEN: 2, FETCH_GAME_SESSION_ID: 3, WAITING_FOR_GAME_SESSION_ID: 4 },
  ES: () => 's', xS: () => 'v', _B: () => 'n', sI: () => () => { status = 1; }, C6e: () => () => { status = 2; },
  WC: () => () => { status = 0; }, I6e: () => () => { status = 4; },
  QBfn: o => 'login:' + o.prompt, QGe: token => 'session:' + idOf({ idToken: token }), fJe: () => ({}), Hb: () => ({}),
};
eval(patched.slice(patched.indexOf('(M=>{\n  let last='), patched.indexOf('/*mca-bridge*/')));
const src8 = patched.slice(patched.lastIndexOf('(async()=>{\nconst tc=', patched.indexOf('/*mca8*/')), patched.indexOf('/*mca8*/'));
const names8 = src8.match(/let sid=([\w$]+);[^]*credentialsList:\[([\w$]+)\?cr:/);
const saver = (c, sid) => new Function('cr', names8[2], names8[1], src8)(c || account().credentials, c, sid);
const from = patched.indexOf('/*mca-picker2*/');
const picker = patched.slice(from, patched.indexOf('})();', from) + 5);

const realInterval = global.setInterval;
global.setInterval = (f, ms) => { if (ms === 500) return realInterval(f, 5); }; // the sign-in's; the others draw the list
// Everything that was started has been saved.
const quiet = async () => { for (let i = 0; i < 5; i++) { await wait(20); await M.change(() => {}); } };
// A new start of the launcher, with A active
const again = async (ids, sessions) => {
  if (window.__t) window.__t.newSwitch(null);
  await quiet();
  ls['mca.dead'] = '{}'; ls['mca.sessions'] = JSON.stringify(Object.fromEntries(sessions.map(i => [i, { sessionId: 's' + i }])));
  const list = ids.map(i => cred(i, 'r' + i, 1));
  key = 1; file = { key: 1, store: { credentialsList: list, gameSessionId: 'sA' } };
  state = { accounts: { jagexAccount: { accountId: 'A', credentials: list[0], gameSessionId: 'sA' }, runeScapeAccountIds: ['a1'] },
    auth: { openIdConfig: {} } };
  status = 0; used = new Set(); twice = []; expired = new Set(); popups = []; alerts.length = 0; erased = 0;
  check5 = async () => { await wait(10); };
  M.saved = null; window.__mcaPickerReady = false;
  eval(picker.replace(/\}\)\(\);\s*$/, 'window.__t={doSwitch,doRemove,refreshAllAndNames,restoreSession,newSwitch};})();'));
};
const first = () => idOf(file.store.credentialsList[0]);
const saved = id => file.store.credentialsList.find(c => idOf(c) === id).refreshToken;

(async () => {
  await again(['A', 'B', 'C'], ['A', 'B', 'C']);
  // The list reads M.saved, or the file through the queue.
  let running = true, reads = 0;
  const drawing = (async () => { while (running) { if (!M.saved) await M.change(() => {}); reads++; await wait(1); } })();
  for (let i = 0; i < 40; i++) { window.__t.doSwitch('BCA'[i % 3], popup()); await wait(i % 4 ? 45 : 5); }
  await wait(300);
  await quiet();
  running = false; await drawing;
  check('T1 40 switches: no account is lost', erased === 0 && file.store.credentialsList.length === 3 && reads > 50, [erased, file, reads]);
  check('T1b the last one is active, with its own session', first() === account().accountId && account().accountId === 'BCA'[39 % 3]
    && file.store.gameSessionId === 's' + first(), [file, account()]);

  await again(['A', 'B', 'C'], ['A', 'B', 'C']);
  expired = new Set(['rB', 'rC']);
  check5 = () => wait(300);
  window.__t.refreshAllAndNames();
  await wait(8);
  window.__t.doSwitch('C', popup());
  await until(() => saved('C') === 'rC+');
  check('T2a a new token is saved before the session is checked', saved('C') === 'rC+' && account().accountId === 'A', file);
  window.__t.doSwitch('C', popup());
  await until(() => account().accountId === 'C');
  await quiet();
  check('T2b no token is used twice', twice.length === 0 && saved('B') === 'rB+' && saved('C') === 'rC+', [twice, file]);

  await again(['A', 'B'], ['A']);
  let w = popup();
  window.__t.doSwitch('B', w);
  await until(() => w.urls.length);
  check('T3a nothing of A is left while signing in as B', account().accountId === 'B' && account().gameSessionId === null
    && state.accounts.runeScapeAccountIds.length === 0 && !M.charOk('sA', ['a1']), state);
  w.close();
  await until(() => status === 0);
  await quiet();
  check('T3b nor after cancelling', status === 0 && account().gameSessionId === null && file.store.gameSessionId === null && first() === 'B', file);
  await window.__t.restoreSession();
  check('T3c A keeps its own session', JSON.parse(ls['mca.sessions']).A.sessionId === 'sA' && !JSON.parse(ls['mca.sessions']).B, ls);
  window.__t.doSwitch('A', popup());
  await until(() => account().accountId === 'A' && account().gameSessionId === 'sA');
  check('T3d and A works again', account().gameSessionId === 'sA' && M.charOk('sA', ['a1']));

  await again(['A', 'B'], ['A', 'B']);
  check5 = async () => { throw new Error('Game session id validity unknown (probably due to network issue)'); };
  w = popup();
  await window.__t.doSwitch('B', w);
  check('T4a offline: stays on the account, without a sign-in', account().accountId === 'A' && account().gameSessionId === 'sA'
    && first() === 'A' && w.closed && w.urls.length === 0 && /could not be reached/.test(alerts[0]), [file, alerts]);
  window.__t.doRemove('A');
  await until(() => account().accountId === 'B');
  await quiet();
  check('T4b removing the active account still goes to the next', account().gameSessionId === 'sB' && file.store.credentialsList.length === 1, file);

  await again(['A', 'B', 'C'], ['A', 'B', 'C']);
  check5 = sid => wait(sid === 'sB' ? 300 : 5);
  window.__t.doSwitch('B', popup());
  await wait(20);
  window.__t.doSwitch('C', popup());
  await wait(500);
  await quiet();
  check('T5a a slow earlier switch does not win', account().accountId === 'C' && first() === 'C' && popups[0].closed, [first(), popups]);
  await again(['A', 'B', 'C'], ['A']);
  w = popup();
  window.__t.doSwitch('B', w);
  await until(() => w.urls.length);
  window.__t.doSwitch('C', w);
  await until(() => w.urls.length > 1);
  status = 3;
  await until(() => w.urls.length > 2);
  await wait(30);
  check('T5b a second sign-in in the same window is not disturbed', w.urls.join() === 'login:consent,login:consent,session:C' && !w.closed, w.urls);

  // On to step 2: the game session arrives.
  M.dispatch(M.iI({ sessionId: 'sC2' }));
  status = 0;
  await until(() => w.closed);
  await quiet();
  check('T6a the sign-in ends with its own session', w.closed && file.store.gameSessionId === 'sC2' && first() === 'C'
    && JSON.parse(ls['mca.sessions']).C.sessionId === 'sC2', file);
  await again(['A', 'B'], ['A']);
  w = popup();
  window.__t.doSwitch('B', w);
  await until(() => w.urls.length);
  M.dispatch(M.HI(cred('A', 'rA2', 1), 'A'));
  status = 3;
  await until(() => w.urls.length > 1);
  check('T6b another account: asks to sign in once more', w.urls[1] === 'login:login', w.urls);
  const now = Date.now;
  Date.now = () => now() + 181000;
  await until(() => w.closed);
  Date.now = now;
  check('T6c after three minutes the window closes', w.closed && status === 0);
  process.exit(process.exitCode || 0);
})().catch(e => { realLog('FAIL', e); process.exit(1); });
