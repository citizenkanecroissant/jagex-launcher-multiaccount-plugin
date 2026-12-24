// Tests that the plugin does not refresh tokens while the launcher is starting.
// Then tests the names, characters and place of the list after switching to another account and quickly back. As in the
// launcher, a switch leaves the previous account's name in the page's state, and answers can arrive late.
const fs = require('fs');
const patched = fs.readFileSync('target/mcatest/index-patched.js', 'utf8');
const start = patched.indexOf('/*mca-picker2*/') >= 0
  ? patched.indexOf('/*mca-picker2*/')
  : patched.indexOf('/*mca-picker*/');
const end = patched.indexOf('})();', start) + 5;
const pickerSrc = patched.slice(start, end);
console.log('picker extracted:', pickerSrc.length, 'chars');

function cred(sub, rt) {
  return { idToken: 'x.' + Buffer.from(JSON.stringify({ sub: sub })).toString('base64url') + '.y', accessToken: 'at-' + rt, refreshToken: rt };
}
const credA = cred('A-account', 'ra');
const credB = cred('B-account', 'rb');

// A minimal browser
const lsStore = { 'mca.sessions': JSON.stringify({
  'A-account': { sessionId: 'sess-A', savedAt: Date.now() }, 'B-account': { sessionId: 'sess-B', savedAt: Date.now() } }) };
function elStub(tag) {
  return {
    tag: tag || 'div', style: {}, children: [], attrs: {}, listeners: {},
    textContent: '', innerHTML: '', className: '', id: '', type: '',
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    get nextElementSibling() { const c = this.parentElement ? this.parentElement.children : []; return c[c.indexOf(this) + 1] || null; },
    appendChild(ch) { this.children.push(ch); return ch; },
    querySelector() { return null; },
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    dispatch(ev) { (this.listeners[ev] || []).forEach(fn => fn()); },
  };
}
const allEls = [];
// The picker inserts its list before the parent of the Game client button, so these need parents too.
const stockWidget = elStub('div');            // the parent of the Game client button
const stockWrapper = elStub('div');           // and that one's parent
stockWrapper.parentElement = stockWrapper;    // avoid infinite walk (w.parentElement !== body)
stockWidget.parentElement = stockWrapper;
stockWrapper.children.push(stockWidget);
stockWrapper.insertBefore = function (el, ref) {
  this.children = this.children.filter(c => c !== el);
  this.children.splice(this.children.indexOf(ref), 0, el);
  el.parentElement = this;
  return el;
};
const stockSelect = elStub('button');
stockSelect.setAttribute('data-testid', 'clients-select');
stockSelect.parentElement = stockWidget;
allEls.push(stockWidget, stockWrapper, stockSelect);
global.window = {
  localStorage: { getItem: k => lsStore[k] ?? null, setItem: (k, v) => { lsStore[k] = String(v); } },
  open: () => ({ close() {}, document: { write() {} } }),
  __mca: null,
  location: { href: 'file:///test', reload: () => {} },
};
global.document = {
  getElementById: (id) => allEls.find(el => el.id === id) || null,
  querySelector: (sel) => (sel === '[data-testid="clients-select"]' ? stockSelect : null),
  head: { appendChild() {} },
  body: { appendChild(el) { allEls.push(el); }, removeChild() {} },
  createElement: (tag) => { const el = elStub(tag); allEls.push(el); return el; },
};
const alerts = [];
global.alert = m => alerts.push(m);
global.confirm = () => true;

// The launcher's functions
const realLog = console.log;
console.log = () => {};
const redux = {
  accounts: { jagexAccount: null },
  auth: { openIdConfig: { clientId: 'mock' } },
};
const NAMES = { 'A-account': { displayName: 'Name-A', suffix: '1' }, 'B-account': { displayName: 'Name-B', suffix: '2' } };
const NAME_ACTION = 'accounts/receivedJagexAccountNameUpdate';
let store = { credentialsList: [credA, credB], gameSessionId: 'sess-A' };
const fetched = [];
const refreshed = [];
const cleared = [];
const reduce = action => {
  const ja = redux.accounts.jagexAccount;
  if (typeof action === 'function') action();
  else if (action.type === NAME_ACTION) redux.accounts.jagexAccount = { ...ja, accountName: { ...action.payload } };
};
global.window.__mca = {
  Xe: { environment: 'production' },
  getState: () => redux,
  dispatch: reduce,
  cz: async () => JSON.parse(JSON.stringify(store)),
  LUe: async (env, s) => { store = JSON.parse(JSON.stringify(s)); },
  qB: async c => { refreshed.push(c.refreshToken); return c; },
  FYe: async () => {},
  IYe: async id => { if (id === 'B-account') throw new Error(store.credentialsList.some(c => c.accessTokenExpiry) ? 'RequestTimedOutError'
    : 'Invalid response - HTTP error from Jagex Account Name API: Authorization Required'); return NAMES[id]; },
  charCache: { clear() { cleared.push(fetched.length); } },
  HI: (c, id) => () => {
    redux.accounts.jagexAccount = { ...redux.accounts.jagexAccount, accountId: id, credentials: c };
  },
  iI: ({ sessionId }) => () => { redux.accounts.jagexAccount = { ...redux.accounts.jagexAccount, gameSessionId: sessionId }; },
  uG: sid => () => { fetched.push(sid); },
};

eval(patched.slice(patched.indexOf('(M=>{\n  let last='), patched.indexOf('/*mca-bridge*/'))); // M.change
eval(pickerSrc);

// The launcher's own code that receives a name, as the rule mca-name changed it
const site = patched.match(/const ([\w$]+)=await ([\w$]+)\(([\w$]+),([\w$]+),([\w$]+)\.environment\);\(!window\.__mca[^;]*?&&([\w$]+)\(([\w$]+)\(\{\.\.\.\1\}\)\)\/\*mca-name\*\//);
const AsyncFunction = (async () => {}).constructor;
const nameArrives = id => new AsyncFunction(site[2], site[3], site[4], site[5], site[6], site[7], site[0])(
  async () => NAMES[id], id, 'token', {}, reduce, payload => ({ type: NAME_ACTION, payload }));

function check(name, cond, extra) {
  realLog(name + ': ' + (cond ? 'PASS' : 'FAIL') + (extra !== undefined ? '  [' + extra + ']' : ''));
  if (!cond) process.exitCode = 1;
}
const option = id => allEls.filter(el => el.attrs['data-testid'] === 'mca-account-select-option-' + id && el.children.length).pop();
const label = id => option(id).children[0].textContent;
const shown = () => allEls.filter(el => el.attrs['data-role'] === 'label').pop().textContent;
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async what => { for (let i = 0; i < 60 && !what(); i++) await wait(50); };
const active = () => redux.accounts.jagexAccount;

(async () => {
  await wait(1500);
  check('T0a no refresh while the launcher is signing in', refreshed.length === 0, refreshed.join());
  redux.accounts.jagexAccount = { accountId: 'A-account', gameSessionId: 'sess-A', accountName: { displayName: 'Name-A', suffix: '1' } };
  await until(() => refreshed.length);
  check('T0b after that, only the account that is not active', refreshed.join() === 'rb', refreshed.join());
  await until(() => option('B-account') && label('B-account') === 'Expired - Relog');
  check('T1 a blocked token asks to sign in, without the whole id', label('B-account') === 'Expired - Relog', label('B-account'));
  await nameArrives('A-account');
  check('T2 the name that the launcher receives is shown', shown() === 'Name-A#1', shown());

  // Clicking it signs in, also with a game session that works. The popup needs parts of the launcher that are not here,
  // so it only says so.
  option('B-account').dispatch('click');
  await until(() => alerts.length);
  check('T2b clicking it signs in again', /flow could not start/.test(alerts[0]) && store.gameSessionId === null, alerts[0]);
  // The new tokens
  store.credentialsList.forEach(c => { if (c.refreshToken === 'rb') c.accessTokenExpiry = 1e10; });
  option('A-account').dispatch('click');
  await until(() => active().accountId === 'A-account' && label('B-account') === 'Account B-ac');
  check('T2c new tokens end it', label('B-account') === 'Account B-ac', label('B-account'));

  // The new name has not arrived: the state still has that of A.
  option('B-account').dispatch('click');
  await until(() => active().accountId === 'B-account');
  await wait(1200);
  check('T3 the previous name is not shown for the new account', shown() === 'Account B-ac' && label('A-account') === 'Name-A#1', shown());
  check('T4 characters of the previous account are cleared before the fetch', cleared.includes(0));
  await nameArrives('B-account');
  check('T5 the new name is shown', shown() === 'Name-B#2' && active().accountName.displayName === 'Name-B', shown());

  // Quickly back. The answer for B is late, and there is none for A.
  const before = fetched.length;
  option('A-account').dispatch('click');
  await until(() => active().accountId === 'A-account' && fetched.length > before);
  check('T6 the launcher itself has the right name at once', active().accountName.displayName === 'Name-A');
  await nameArrives('B-account');
  await until(() => shown() === 'Name-A#1');
  check('T7 a late name does not replace it', active().accountName.displayName === 'Name-A' && shown() === 'Name-A#1', shown());
  check('T8 names are kept for the next start', JSON.parse(lsStore['mca.names'] || '{}')['B-account']?.displayName === 'Name-B');

  // A game starts: the launcher puts its new Play button before the Game client.
  const play = elStub('button');
  stockWrapper.insertBefore(play, stockWidget);
  await wait(3000);
  const lists = stockWrapper.children.filter(el => el.id === 'mca-account-select');
  check('T9 a new Play button does not add lists', lists.length === 1, lists.length);
  check('T10 the list is back above the Game client', stockWrapper.children.indexOf(play) === 0 && lists[0].nextElementSibling === stockWidget);
  check('T11 no more fetches for the account that was left', !fetched.slice(before).includes('sess-B'), fetched.slice(before).join());
  process.exit(process.exitCode || 0);
})().catch(e => { realLog('FAIL: ' + e.stack); process.exit(1); });
