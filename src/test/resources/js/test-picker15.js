// Tests how spa/mca-picker.js shows an account that must sign in again:
// 1. its name, followed by '(Expired - Relog)'
// 2. the active account's name without it
// 3. markDead saves this in localStorage
// 4. a second markDead changes nothing
// 5. a temporary failure does not count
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
const credA = cred('acct-A', 'ra');  // ACTIVE
const credB = cred('acct-B', 'rb');  // inactive -> refresh target

// A minimal browser. acct-B was marked in an earlier session.
const lsStore = { 'mca.dead': JSON.stringify({ 'acct-B': '0' }) };
let saveCount = 0;
function elStub(tag) {
  return {
    tag: tag || 'div', style: {}, children: [], attrs: {}, listeners: {},
    textContent: '', innerHTML: '', className: '', id: '', type: '',
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    appendChild(ch) { this.children.push(ch); return ch; },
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
stockWrapper.insertBefore = function (newEl, ref) { this.children.push(newEl); newEl.parentElement = this; return newEl; };
const stockSelect = elStub('button');
stockSelect.setAttribute('data-testid', 'clients-select');
stockSelect.parentElement = stockWidget;
allEls.push(stockWidget, stockWrapper, stockSelect);
global.window = {
  localStorage: { getItem: k => lsStore[k] ?? null, setItem: (k, v) => { lsStore[k] = String(v); saveCount++; } },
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
global.alert = () => {};
global.confirm = () => true;

// The launcher's functions
let refreshMode = 'ok';       // 'ok' | 'dead' | 'transient'
const logs = [];
const realLog = console.log;
console.log = (...a) => { logs.push(a.join(' ')); realLog(...a); };
// The launcher stores the active account's name. The picker looks up every name that it does not know.
const reduxName = { accountId: 'acct-A', displayName: 'Name-acct-A', suffix: '9' };
global.window.__mca = {
  Xe: { environment: 'production' },
  getState: () => ({
    accounts: { jagexAccount: { accountId: 'acct-A', accountName: reduxName } },
    auth: { openIdConfig: { clientId: 'mock' } },
  }),
  cz: async () => ({ credentialsList: [credA, credB], gameSessionId: 'sess-old' }),
  qB: async (c) => {
    if (c.refreshToken === 'rb') {
      if (refreshMode === 'dead') throw new Error('Token response was 400: invalid_grant');
      if (refreshMode === 'transient') throw new Error('RequestTimedOutError');
    }
    return { idToken: c.idToken, refreshToken: 'rot-' + c.refreshToken };
  },
  // The picker adds the '#'.
  IYe: async (id) => ({ displayName: 'Name-' + id, suffix: '9' }),
  LUe: async () => {},
  dispatch: async () => {},
};

eval(patched.slice(patched.indexOf('(M=>{\n  let last='), patched.indexOf('/*mca-bridge*/'))); // M.change
eval(pickerSrc.replace(/\}\)\(\);\s*$/, 'window.__mcaTest={refresh:refresh,forget:M.forget};})();'));

function check(name, cond, extra) {
  realLog(name + ': ' + (cond ? 'PASS' : 'FAIL') + (extra !== undefined ? '  [' + extra + ']' : ''));
  if (!cond) process.exitCode = 1;
}
// The label is the first child of the list item.
function optionText(testid) {
  for (let i = allEls.length - 1; i >= 0; i--) {
    const el = allEls[i];
    if (el.attrs && el.attrs['data-testid'] === testid && el.children.length) {
      const span = el.children[0];
      return span.children.length ? span.children[0].textContent : span.textContent;
    }
  }
  return null;
}

// Long enough for the first poll and the names to arrive
setTimeout(() => {
  // 1
  const t1 = optionText('mca-account-select-option-acct-B');
  check('T1 expired account shows its name and that it must sign in', t1 === 'Name-acct-B#9 (Expired - Relog)', t1);
  // 2
  const t2 = optionText('mca-account-select-option-acct-A');
  check('T2 active account plain', t2 === 'Name-acct-A#9', t2);

  // 3 and 4: with the helpers taken out of the page
  const varSrc = pickerSrc.slice(
    pickerSrc.indexOf('var REFRESHED=false;'),
    pickerSrc.indexOf('function subOf')
  );
  const helperSrc = pickerSrc.slice(
    pickerSrc.indexOf('function loadDead'),
    pickerSrc.indexOf('function subOf')
  );
  const mkHelpers = new Function('window', varSrc + helperSrc + '; return { loadDead: loadDead, markDead: markDead };');
  const helpers = mkHelpers(global.window);

  lsStore['mca.dead'] = '{}';
  helpers.markDead('acct-C');
  const t3 = JSON.parse(lsStore['mca.dead'])['acct-C'] === '0';
  check('T3 markDead persists to localStorage', t3, lsStore['mca.dead']);

  const before = lsStore['mca.dead'];
  saveCount = 0;
  helpers.markDead('acct-C');
  check('T4 markDead idempotent', saveCount === 0 && lsStore['mca.dead'] === before, 'saves=' + saveCount);

  // 5
  (async () => {
    lsStore['mca.dead'] = '{}';
    window.__mcaTest.forget('acct-B');
    refreshMode = 'transient';
    await window.__mcaTest.refresh('acct-B', {});
    check('T5a a temporary failure does not count', !JSON.parse(lsStore['mca.dead'])['acct-B'], lsStore['mca.dead']);
    refreshMode = 'dead';
    await window.__mcaTest.refresh('acct-B', {});
    check('T5b a refused token does', JSON.parse(lsStore['mca.dead'])['acct-B'] === '0', lsStore['mca.dead']);
    process.exit(process.exitCode || 0);
  })();
}, 2600);
